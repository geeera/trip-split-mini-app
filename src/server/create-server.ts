import { randomUUID } from 'node:crypto';
import { createServer as createHttpServer, type IncomingMessage, type Server } from 'node:http';
import { z } from 'zod';
import { MAX_TITLE_LENGTH, TripError, validateExpense } from '../domain/trip';
import type { TripView } from '../domain/trip-api';
import { InitDataError, verifyInitData } from './init-data';
import type { TripRepository } from './trip-repository';

const MAX_BODY_BYTES = 8_192;
const MAX_MEMBERS = 50;
const memberId = z.string().min(1).max(20);
const expenseSchema = z
  .object({ title: z.string().max(MAX_TITLE_LENGTH), amount: z.number(), paidBy: memberId, sharedBy: z.array(memberId).max(MAX_MEMBERS) })
  .strict();
/** Anyone with the id can join the trip, so it must be too long to guess. */
const tripIdSchema = z.string().regex(/^[\w-]{16,64}$/);

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function readJson(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, 'The request is too large');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'The body must be valid JSON');
  }
}

export interface ServerOptions {
  readonly trips: TripRepository;
  readonly botToken: string;
  readonly now: () => number;
  readonly logError: (error: unknown) => void;
}

/** JSON API of the Mini App. Each request carries the signed Telegram data in the Authorization header. */
export function createServer({ trips, botToken, now, logError }: ServerOptions): Server {
  async function handle(request: IncomingMessage): Promise<TripView> {
    const [scheme, initData = ''] = (request.headers.authorization ?? '').split(/ (.*)/s);
    if (scheme !== 'tma') throw new HttpError(401, 'Open the app from Telegram');
    const { userId, name, startParam } = verifyInitData(initData, botToken, Math.floor(now() / 1000));
    const tripId = tripIdSchema.safeParse(startParam);
    if (!tripId.success) throw new HttpError(400, 'Open the app from the link of a trip');

    const { members } = trips.find(tripId.data);
    if (members.length >= MAX_MEMBERS && !members.some(({ id }) => id === userId)) throw new HttpError(403, 'The trip is full');
    trips.saveMember(tripId.data, { id: userId, name });

    const route = `${request.method} ${request.url}`;
    const removal = /^DELETE \/api\/expenses\/([\da-f-]{36})$/.exec(route);
    if (route === 'POST /api/expenses') {
      const body = expenseSchema.safeParse(await readJson(request));
      if (!body.success) throw new HttpError(400, 'The expense is not complete');
      const expense = validateExpense(body.data, trips.find(tripId.data).members);
      trips.addExpense(tripId.data, { ...expense, id: randomUUID(), addedBy: userId });
    } else if (removal?.[1]) {
      if (!trips.removeExpense(tripId.data, removal[1], userId)) throw new HttpError(403, 'Only the person who added an expense can remove it');
    } else if (route !== 'GET /api/trip') {
      throw new HttpError(404, 'Not found');
    }
    return { trip: trips.find(tripId.data), you: userId };
  }

  return createHttpServer(async (request, response) => {
    const send = (status: number, body: unknown) => {
      response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      response.end(JSON.stringify(body));
    };
    try {
      send(200, await handle(request));
    } catch (error) {
      if (error instanceof HttpError) return send(error.status, { error: error.message });
      if (error instanceof TripError) return send(400, { error: error.message });
      // The reason is not sent, because it would help to forge the data.
      if (error instanceof InitDataError) return send(401, { error: 'Open the app from Telegram again' });
      logError(error);
      send(500, { error: 'Something went wrong' });
    }
  });
}
