import { createHmac } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TripView } from '../domain/trip-api';
import { createServer } from './create-server';
import { verifyInitData } from './init-data';
import { TripRepository } from './trip-repository';

/** Not a real token: it only has the right shape. */
const TOKEN = `1:${'t'.repeat(35)}`;
const NOW = 1_800_000_000;
const TRIP = 'trip-abcdefghijklmnop';

function sign(fields: Record<string, string>, token = TOKEN): string {
  const checkString = Object.entries(fields).map(([key, value]) => `${key}=${value}`).sort().join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(token).digest();
  return new URLSearchParams({ ...fields, hash: createHmac('sha256', secret).update(checkString).digest('hex') }).toString();
}
const session = (id: number, name: string, trip = TRIP) =>
  sign({ auth_date: String(NOW), start_param: trip, user: JSON.stringify({ id, first_name: name }) });

describe('verifyInitData', () => {
  const valid = session(5, 'Іра & Co');

  it('reads the user from signed data', () => {
    expect(verifyInitData(valid, TOKEN, NOW + 60)).toEqual({ userId: '5', name: 'Іра & Co', startParam: TRIP });
  });

  it.each([
    ['a changed user', valid.replace('%3A5', '%3A6')],
    ['no hash', 'auth_date=1'],
    ['a hash of the wrong length', valid.replace(/hash=\w{4}/, 'hash=')],
    ['another bot', sign({ auth_date: String(NOW), user: '{"id":5,"first_name":"Ira"}' }, `2:${'x'.repeat(35)}`)],
    ['a repeated field', `${valid}&user=%7B%7D`],
    ['a broken user', sign({ auth_date: String(NOW), user: '{' })],
    ['no date', sign({ user: '{"id":5,"first_name":"Ira"}' })],
  ])('refuses %s', (_, initData) => {
    expect(() => verifyInitData(initData, TOKEN, NOW)).toThrow();
  });

  it('refuses data that is older than a day or comes from the future', () => {
    expect(() => verifyInitData(valid, TOKEN, NOW + 86_401)).toThrow('Expired');
    expect(() => verifyInitData(valid, TOKEN, NOW - 3_600)).toThrow('Expired');
  });
});

describe('the API', () => {
  const logError = vi.fn();
  let trips: TripRepository;
  let server: ReturnType<typeof createServer>;
  let url: string;

  beforeEach(async () => {
    trips = new TripRepository(':memory:');
    server = createServer({ trips, botToken: TOKEN, now: () => NOW * 1000, logError });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterEach(() => {
    server.close();
    trips.close();
    expect(logError).not.toHaveBeenCalled();
  });

  const call = async (who: string, method: string, path: string, body?: unknown) => {
    const response = await fetch(url + path, {
      method, headers: { authorization: `tma ${who}` }, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, view: (await response.json()) as TripView };
  };
  const ira = session(1, 'Ira');
  const max = session(2, 'Max');
  const expense = { title: 'Fuel', amount: 1_001, paidBy: '1', sharedBy: ['1', '2'] };

  it('adds people who open the link and keeps their expenses', async () => {
    await call(ira, 'GET', '/api/trip');
    await call(max, 'GET', '/api/trip');
    const { view } = await call(ira, 'POST', '/api/expenses', expense);
    expect(view).toMatchObject({ you: '1', trip: { members: [{ name: 'Ira' }, { name: 'Max' }], expenses: [{ ...expense, addedBy: '1' }] } });
  });

  it('lets only the author remove an expense', async () => {
    await call(max, 'GET', '/api/trip');
    const { view } = await call(ira, 'POST', '/api/expenses', expense);
    const path = `/api/expenses/${view.trip.expenses[0]!.id}`;
    expect((await call(max, 'DELETE', path)).status).toBe(403);
    expect((await call(ira, 'DELETE', path)).view.trip.expenses).toEqual([]);
  });

  it('keeps trips apart', async () => {
    await call(max, 'GET', '/api/trip');
    const { view } = await call(ira, 'POST', '/api/expenses', expense);
    const other = session(1, 'Ira', 'another-trip-1234567');
    expect((await call(other, 'GET', '/api/trip')).view.trip.expenses).toEqual([]);
    expect((await call(other, 'DELETE', `/api/expenses/${view.trip.expenses[0]!.id}`)).status).toBe(403);
  });

  it.each([
    [{ ...expense, sharedBy: ['1', '9'] }, 400],
    [{ ...expense, amount: '5' }, 400],
    [{ ...expense, addedBy: '2' }, 400],
    [{ ...expense, title: 'x'.repeat(9_000) }, 413],
  ])('refuses a bad expense %#', async (body, status) => {
    expect((await call(ira, 'POST', '/api/expenses', body)).status).toBe(status);
  });

  it('refuses unsigned requests, short trip ids and unknown paths', async () => {
    expect((await fetch(`${url}/api/trip`)).status).toBe(401);
    expect((await call('user=1', 'GET', '/api/trip')).status).toBe(401);
    expect((await call(session(1, 'Ira', 'short'), 'GET', '/api/trip')).status).toBe(400);
    expect((await call(ira, 'GET', '/api/other')).status).toBe(404);
  });

  it('stores text that looks like SQL as text', async () => {
    await call(max, 'GET', '/api/trip');
    const title = "'); DROP TABLE expenses; --";
    expect((await call(ira, 'POST', '/api/expenses', { ...expense, title })).view.trip.expenses[0]?.title).toBe(title);
  });
});
