import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

/** Telegram signs the data once, when the app is opened. An old copy must not work for ever. */
const MAX_AGE_SECONDS = 24 * 60 * 60;
/** Allows for a small difference between the clocks. */
const MAX_CLOCK_SKEW_SECONDS = 60;

const userSchema = z.object({ id: z.number().int().positive(), first_name: z.string().min(1).max(128) });

export interface TelegramSession {
  readonly userId: string;
  readonly name: string;
  /** Comes from the link that opened the app: t.me/<bot>/<app>?startapp=<trip> */
  readonly startParam: string | null;
}

export class InitDataError extends Error {
  override readonly name = 'InitDataError';
}

/**
 * Checks the signature that Telegram puts on the data of a Mini App. Everything else the
 * page says about the user can be changed by the user.
 * https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 */
export function verifyInitData(initData: string, botToken: string, nowSeconds: number): TelegramSession {
  const fields = new URLSearchParams(initData);
  const hash = fields.get('hash') ?? '';
  if (new Set(fields.keys()).size !== fields.size) throw new InitDataError('Repeated fields');
  const checkString = [...fields].filter(([key]) => key !== 'hash').map(([key, value]) => `${key}=${value}`).sort().join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expected = createHmac('sha256', secret).update(checkString).digest();
  const received = Buffer.from(/^[\da-f]{64}$/.test(hash) ? hash : '', 'hex');
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) throw new InitDataError('Wrong signature');

  const signedAt = Number(fields.get('auth_date'));
  const age = nowSeconds - signedAt;
  if (!Number.isSafeInteger(signedAt) || age > MAX_AGE_SECONDS || age < -MAX_CLOCK_SKEW_SECONDS) throw new InitDataError('Expired');

  let user: unknown;
  try {
    user = JSON.parse(fields.get('user') ?? '');
  } catch (error) {
    throw new InitDataError('Unreadable user', { cause: error });
  }
  const parsed = userSchema.safeParse(user);
  if (!parsed.success) throw new InitDataError('Unexpected user');
  return { userId: String(parsed.data.id), name: parsed.data.first_name, startParam: fields.get('start_param') };
}
