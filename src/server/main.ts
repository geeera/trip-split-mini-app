import { z } from 'zod';
import { createServer } from './create-server';
import { TripRepository } from './trip-repository';

const schema = z.object({
  BOT_TOKEN: z.string().regex(/^\d+:[\w-]{30,}$/, 'must be a token issued by @BotFather'),
  DATABASE_PATH: z.string().min(1).default('./trips.sqlite'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(8788),
});

const env = schema.safeParse(process.env);
if (!env.success) {
  // Field names only: the values may contain the token.
  throw new Error(`Invalid configuration. ${env.error.issues.map(({ path, message }) => `${path.join('.')}: ${message}`).join('; ')}`);
}

const trips = new TripRepository(env.data.DATABASE_PATH);
const server = createServer({
  trips,
  botToken: env.data.BOT_TOKEN,
  now: Date.now,
  logError: (error) => console.error(JSON.stringify({ event: 'request_failed', error: String(error) })),
});

server.listen(env.data.PORT, () => console.info(JSON.stringify({ event: 'server_started', port: env.data.PORT })));
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => server.close(() => trips.close()));
