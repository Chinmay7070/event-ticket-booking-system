# Working rules for this repository

Event Ticket Booking System: a full-stack take-home assessment built with strict TDD.
Every Claude Code session on this repo must follow these rules.

## Requirements

- The source of truth is the assessment brief: `../Event_Ticket_Booking_System_Incubyte_Assessment.pdf`
  (one folder above this repo). Read it before starting any feature.
- The PDF stays outside the repository. **Never copy it into the repo or commit it.** The repo is public.
- Do not invent endpoints or business rules. If the brief is unclear, ask.

## Stack

- Backend (`backend/`): Node.js 20+, TypeScript (strict), Express 5, Prisma 7 + PostgreSQL, Zod, bcryptjs, JWT, helmet, CORS allowlist, express-rate-limit, pino.
- Backend tests: Vitest + Supertest against a **separate Postgres test database**. No in-memory database anywhere.
- Frontend (`frontend/`, added later): React + Vite + TypeScript + Tailwind.
- Local database: `docker compose up -d --wait` (Postgres 16, `ticket_booking_dev` and `ticket_booking_test`).

## Strict red-green-refactor

1. **Red**: write a failing test first. Run it, watch it fail for the right reason, and commit it (`test: ...`).
2. **Green**: write the minimum code that makes it pass. Run the tests, and commit (`feat:` or `fix:`).
3. **Refactor**: clean up only if there is something worth cleaning. Tests stay green. Commit (`refactor: ...`).

No implementation before its test. Never edit a test just to make it pass; change it only when the requirement changed.
Do not add a pre-commit hook that runs tests, because red commits are supposed to fail.

## Architecture

- Feature modules live in `backend/src/modules/{auth,events,bookings}`.
  Each follows **routes -> controller -> service -> repository**.
- Controllers stay thin: parse input, call a service, shape the response. No business logic.
- Services hold the business rules. They receive their dependencies (repositories, clock, hasher, token signer) through
  constructors or factory functions, so unit tests can pass fakes.
- **Only repositories talk to Prisma.** Nothing else imports the Prisma client.
  The exceptions are the seed (`src/shared/database/seed.ts`) and test helpers/builders, which are not request-handling code.
- Get the client with `getPrisma()` from `src/shared/database/prisma.ts` (one shared instance). The generated client
  in `src/generated/prisma` is git-ignored: run `npm run db:generate` after changing `schema.prisma`
  (Prisma 7 does not generate after `migrate dev`).
- Money is integer paise (`*Paise` fields). Never use floats for prices.
- Schema changes: write the failing test first, then change `schema.prisma`, create the migration with
  `npm run db:migrate -- --create-only --name <name>`, add any CHECK constraints by hand in the SQL, then apply it.
- Shared code: `src/config` (env), `src/middleware`, `src/shared/{errors,logger,utils}`.
- `src/app.ts` exports `createApp()` and never calls `listen()`. `src/server.ts` starts the server.
- Tests: `backend/tests/unit` (services with fakes), `backend/tests/integration` (HTTP via Supertest + real test DB),
  `backend/tests/helpers`.
- Every error response has one shape: `{ "error": { "code", "message", "details?" } }`. Throw `AppError`
  (or let Zod errors through) and let the central error handler format it. Unknown errors return a generic 500.
  Never send stack traces or internal messages to the client.

## Security basics

- bcrypt cost comes from `BCRYPT_SALT_ROUNDS` (12 normally; a low value such as 4 in tests so the suite stays fast).
- The JWT secret comes only from env. Never hard-code it or log it.
- Never return password hashes in any response.
- A wrong email and a wrong password get the **same generic message** at login.
- Never trust the client for `role`, `userId` or price. Registration cannot choose a role; the user id comes from the
  verified token; the booking total is computed on the server from the stored event price.
- Validate every input with Zod at the edge (body, params, query).
- Keep the pino redaction list up to date when a new sensitive field appears.

## Secrets and the chat history

- Never commit a `.env` file. Only `backend/.env.example` (dummy values) is tracked.
- Never print real secrets, tokens or passwords in the chat. The chat history is saved into `prompts/` at the end and
  published with the repo.

## Commit rules (from the assessment)

- Small, frequent commits in Conventional Commits style: `feat:`, `test:`, `fix:`, `refactor:`, `chore:`, `ci:`, `docs:`.
- Subject line under 72 characters. Then a body saying what changed, why and how, in plain developer language.
  No emojis, no marketing tone.
- Every commit written with AI help ends with **two empty lines** and then exactly this trailer:

  ```
  Co-authored-by: Claude <noreply@anthropic.com>
  ```

  Do not add a "Generated with" line.
- Write the message to a temp file **outside the repo** and commit with
  `git commit -F <file> --cleanup=verbatim` so the blank lines survive.
- Commit with the identity already set in this repo's local git config. Do not change it, and never use `--global`.
- Run `npm run lint` and `npm test` (from `backend/`) before every green or refactor commit.

## Useful commands (from `backend/`)

`npm run dev` · `npm run build` · `npm start` · `npm test` · `npm run test:watch` · `npm run test:coverage` ·
`npm run lint` · `npm run format` · `npm run db:generate` · `npm run db:migrate` · `npm run db:deploy` ·
`npm run db:seed` · `npm run db:reset`

Prisma refuses to run `migrate reset` for an AI agent without the user's explicit consent. Never set
`PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION` yourself; ask the user to run `npm run db:reset` instead.
