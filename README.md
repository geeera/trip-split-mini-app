# Trip split

A Telegram Mini App for friends who travel together. Everyone adds what they paid, and the app works out who transfers how much to whom.

Pet project. The people in the demo are made up. The app has not been connected to a real bot yet.

## What is inside

- **Whole kopiykas.** Amounts are integers. When a sum does not divide, the spare kopiykas go to the first people, one each, so nothing disappears.
- **Few transfers.** A group of n people settles in at most n − 1 transfers. A test checks this on 300 random trips.
- **Real identity.** The server checks the signature that Telegram puts on the data of a Mini App, and refuses data older than a day. The page cannot pretend to be someone else.
- **Rights.** Only the author can remove an expense. Trips are separate, and a trip is joined through a link with an id that is too long to guess.
- **One screen, two backends.** The Mini App talks to the server, the demo keeps the trip in memory. Both apply the same rules from `src/domain`.

## Run the demo

```sh
npm install
npm run dev
npm test
```

## Run in Telegram

1. Create a bot and a Mini App with [@BotFather](https://t.me/BotFather).
2. Copy `.env.example` to `.env`, add the token and run `npm start`.
3. Run `npm run build:web` and serve `dist-web` over HTTPS. Send requests for `/api` to the server.
4. Share the link `t.me/<bot>/<app>?startapp=<trip id>`, where the id is 16 to 64 random letters and digits.

Anyone who has the link joins the trip, so share it only in the group chat.

## Stack

TypeScript, Telegram Mini Apps, Node.js, SQLite, Zod, Vite, Vitest
