# Event Ticket Booking System

[![CI](https://github.com/Chinmay7070/event-ticket-booking-system/actions/workflows/ci.yml/badge.svg)](https://github.com/Chinmay7070/event-ticket-booking-system/actions/workflows/ci.yml)

A full-stack application for browsing events and booking tickets. Users find upcoming events, book seats and cancel
their own bookings. Admins create and edit events and add seats. The backend is a REST API on Express and PostgreSQL,
the frontend (called **Marquee**) is a React single-page app, and both were built test-first.

## Features

**Visitors and users**

- Register and log in with email and password
- List upcoming events, with pagination
- Search by name, venue, category, date range and price range; the filters are kept in the URL
- Book one or more tickets and see the total before confirming
- See My Bookings, and cancel a booking before the event starts

**Admins**

- Create, edit and delete events
- Add seats to an event

**Across the app**

- Role-based access, enforced by the API and reflected in the UI
- No overselling, even when many people book the last seats at once
- Works on a 360px wide phone screen

## Tech stack

| Choice | Why |
| --- | --- |
| Node.js and TypeScript (strict) | One language on both sides, with mistakes caught at compile time |
| Express 5 | Small and explicit, and it forwards errors from async handlers to one error handler |
| PostgreSQL 16 | Transactions, row locks and CHECK constraints let the database protect the booking rules |
| Prisma 7 | Typed queries and versioned migrations |
| Zod | One schema validates the input and gives it a type |
| JWT and bcryptjs | Stateless sign-in, and passwords stored only as salted hashes |
| helmet, CORS allowlist, express-rate-limit | Safe default headers, known origins only, and slower password guessing |
| pino | Structured logs with sensitive fields redacted |
| React 19, Vite and Tailwind CSS 4 | A fast build and styling that stays next to the markup |
| React Router and TanStack Query | Filters live in the URL; server data is cached and refreshed after changes |
| react-hook-form | Forms that show client and server errors on the right field |
| Vitest, Supertest, React Testing Library, MSW, Playwright | Unit, API, component and real-browser tests |

## Architecture

```mermaid
flowchart LR
    B[Browser] --> SPA[React SPA]
    SPA -->|JSON over HTTP, Bearer token| API["Express API<br/>helmet, CORS, rate limit on auth,<br/>authentication, validation, controllers"]
    API --> S["Service<br/>business rules"]
    S --> R["Repository<br/>the only code that uses Prisma"]
    R --> DB[("PostgreSQL<br/>unique and CHECK constraints")]
```

Each feature on the backend follows **routes -> controller -> service -> repository**. Controllers only parse input,
call a service and shape the response. Services hold the rules and receive their dependencies (repositories, clock,
password hasher, token signer), so unit tests pass fakes.

```text
backend/
  prisma/            schema and migrations
  src/
    modules/
      auth/          register, login, current user
      events/        list, search, create, edit, delete, add seats
      bookings/      book, my bookings, cancel
    middleware/      authentication, roles, validation, rate limit, errors
    config/          environment variables, validated at start-up
    shared/          database client and seed, errors, logger, utilities
    app.ts           builds the Express app
    server.ts        starts it
  tests/             unit (services with fakes), integration (HTTP and a real database)
frontend/
  src/
    features/        auth, events, bookings, admin
    components/      shared UI: layout, dialogs, toasts, pagination
    lib/             API client, money and date helpers
  e2e/               Playwright check
  screenshots/       the script that captures the images below
docs/                API reference, test report, screenshots
prompts/             AI chat history
```

## How the business rules are enforced

| Rule | How |
| --- | --- |
| Event codes are unique | The code is upper-cased, and a unique index rejects a duplicate. There is no "is it free?" check first, so two requests cannot race. The API answers `409 EVENT_CODE_TAKEN`. |
| Ticket count | Zod accepts a whole number from 1 to 10,000. Seats are taken only if at least that many are left (`409 NOT_ENOUGH_SEATS`). A CHECK constraint requires at least one ticket. |
| No past events | An event must be created or moved to a future time. Lists and search return only events that have not started. Booking, cancelling, editing and adding seats are refused once it has started. The server's clock decides. |
| Price snapshot | A booking stores the unit price and total at the moment of booking. A later price change never alters it. The price sent by a client is ignored. |
| Cancellation | Only the person who booked can cancel, only once, and only before the event starts. The seats go back to the event. |
| Money | Integer paise everywhere (`150000` is 1,500.00 rupees), so there is no floating-point error. Booking totals are `BIGINT`, because price times tickets can exceed a 32-bit integer. |
| Other people's bookings | Cancelling someone else's booking answers **404, not 403**, so the response does not confirm that the id exists (IDOR). Admins get the same answer. |

### Booking and cancelling are atomic

Booking does not read the seat count and then write it. It runs one conditional update inside a transaction:

> take `n` seats **where** this event has at least `n` seats left **and** has not started

PostgreSQL re-checks that condition after waiting for a concurrent booking, so the seats cannot be oversold. The
booking row is written in the same transaction. Cancelling works the same way: the update changes the booking only
**where** it is still confirmed, belongs to this user and the event has not started, so two cancels at once return the
seats only once.

The tests send the requests at the same moment to a real PostgreSQL database
([bookings.test.ts](backend/tests/integration/bookings.test.ts), [events.test.ts](backend/tests/integration/events.test.ts)):

- `sells exactly the 5 seats there are to 10 requests arriving at once`
- `returns the seats exactly once when two cancels arrive at once`
- `loses no seats when several requests arrive at once` (add-seats)

### The database is the last line of defence

Hand-written CHECK constraints in the [migrations](backend/prisma/migrations) hold even if the application code is
wrong: seats available and prices are never negative, a booking has at least one ticket, and its total always equals
unit price times tickets. Foreign keys stop a user or an event with bookings from being deleted.

## API

The full contract, with request rules, responses and error codes, is in [docs/api.md](docs/api.md).
Every error has the same shape: `{ "error": { "code", "message", "details?" } }`.

| Method and path | Who | Purpose |
| --- | --- | --- |
| `GET /api/health` | Anyone | Liveness check |
| `POST /api/auth/register` | Anyone | Create an account |
| `POST /api/auth/login` | Anyone | Get a token |
| `GET /api/auth/me` | Signed in | The current user |
| `GET /api/events` | Signed in | Upcoming events |
| `GET /api/events/search` | Signed in | Filter upcoming events |
| `POST /api/events` | Admin | Create an event |
| `PUT /api/events/:id` | Admin | Change an event |
| `DELETE /api/events/:id` | Admin | Delete an event |
| `POST /api/events/:id/add-seats` | Admin | Add seats |
| `POST /api/events/:id/book` | Signed in | Book tickets |
| `GET /api/bookings/me` | Signed in | Your bookings |
| `POST /api/bookings/:id/cancel` | The booker | Cancel a booking |

## Running it locally

### Prerequisites

- Node.js 22.12 or newer (with npm)
- Docker with Docker Compose, running
- Git

### 1. Get the code and start PostgreSQL

```bash
git clone https://github.com/Chinmay7070/event-ticket-booking-system.git
cd event-ticket-booking-system
docker compose up -d --wait
```

This creates the development and test databases. If port 5432 is already taken, set `POSTGRES_PORT` before the last
command and change the port in the two database URLs in `backend/.env`.

### 2. Backend

```bash
cd backend
npm install
cp .env.example .env      # the defaults work with the Docker database
npm run db:deploy         # apply the migrations
npm run db:seed           # create the admin and the demo events
npm run dev               # http://localhost:4000
```

### 3. Frontend

In a second terminal, from the project folder:

```bash
cd frontend
npm install
cp .env.example .env      # only needed if the API is not on localhost:4000
npm run dev               # http://localhost:5173
```

Keep the frontend on port 5173: it is the origin the backend allows (`CORS_ORIGINS`).

### Log in

Register a new account to use the app as a user. The seeded admin is:

| Email | Password |
| --- | --- |
| `admin@example.com` | `dev-only-admin-password-change-me` |

These are development placeholders from [backend/.env.example](backend/.env.example). **Change `ADMIN_EMAIL`,
`ADMIN_PASSWORD` and `JWT_SECRET` before using this anywhere other than your own machine.** Users cannot register as
admin; the seed is the only way to create one, and it never changes the password of an admin that already exists.

Register and login share a limit of 10 requests per 15 minutes per IP address (`AUTH_RATE_LIMIT_MAX`).

`npm run db:reset` (in `backend/`) drops the development database, rebuilds it and seeds it again.

## Tests

| What | Where to run | Command | Needs |
| --- | --- | --- | --- |
| Backend unit and API tests | `backend/` | `npm test` (`npm run test:coverage`) | The Docker database |
| Frontend tests | `frontend/` | `npm test` (`npm run test:coverage`) | Nothing: the API is mocked |
| Browser check | `frontend/` | `npm run test:e2e` | Seeded dev database and `backend/.env` |

- The backend tests migrate the test database themselves, and only ever wipe a database whose name ends in `_test`.
- Before the first browser check, run `npx playwright install chromium`. It starts both servers if they are not
  running. A user registers, books and cancels, and the admin creates, edits, fills and deletes an event.
- `node scripts/test-report.mjs` (from the project folder) runs all three and rewrites the report.
- `npm run screenshots` (in `frontend/`) retakes the screenshots.

The latest results, coverage tables and every test name are in **[docs/test-report.md](docs/test-report.md)**.
CI runs lint, format check, type check, tests and build for both apps on every push; the browser check runs locally.

## Screenshots

### Log in

![Login page](docs/screenshots/01-login.png)

### Upcoming events

![Events dashboard](docs/screenshots/02-events-dashboard.png)

### Filtered events

![Events filtered by category and price](docs/screenshots/03-events-filtered.png)

### Booking

![Booking dialog with ticket count and total](docs/screenshots/04-booking-dialog.png)

### My Bookings

![One confirmed and one cancelled booking](docs/screenshots/05-my-bookings.png)

### Admin

![Admin table of upcoming events](docs/screenshots/06-admin-events.png)

![New event form](docs/screenshots/07-admin-event-form.png)

### Phone (360px wide)

<img src="docs/screenshots/08-events-mobile-360px.png" alt="Events dashboard on a 360px wide screen" width="360">

## How TDD shows in the history

Work was committed in red-green pairs: a `test:` commit with a failing test, then the `feat:` or `fix:` commit that
makes it pass, with `refactor:` commits where there was something to clean up. No pre-commit hook runs the tests,
because red commits are meant to fail. Some examples:

| Red | Green | What |
| --- | --- | --- |
| `47a9773` | `d3ab8a3` | The first endpoint, `GET /api/health` |
| `4d7747c` | `0eefe1f` | Rules for creating an event |
| `fe6759e` | `01b360c` | NUL characters in text answered 500; now 400 |
| `e45088e` | `b6d33eb` | Large booking totals overflowed a 32-bit integer |
| `55b86b2` | `21a39c0` | Booking rules |
| `d9bee8a` | `125542a` | The My Bookings page |

To see a red step, check out a `test:` commit and run the tests. Two caveats: many frontend red commits fail because
the module under test does not exist yet, not on an assertion, and a few `test:` commits only add coverage for
behaviour that already worked (for example `da56e4b`).

## Known trade-offs and limitations

- **The JWT is kept in `localStorage`.** A script injected through XSS could read it; an `httpOnly` cookie would not
  be readable, but would need CSRF protection.
- **Roles are read from the token**, so a demoted admin keeps admin rights until the token expires (up to 1 hour by
  default).
- **Admins see only upcoming events.** There is no screen for past ones.
- **An event with booking history cannot be deleted**, even if every booking was cancelled.
- **Re-running the seed does not move old demo events.** Once their dates pass, run `npm run db:reset`.
- **Toasts can stack up on phones.**
- **Behind a reverse proxy, Express `trust proxy` must be configured**, or the rate limit counts every visitor as one
  address. The app does not set it today.

## My AI Usage

### Tools

- **Claude on claude.ai** (two chat sessions): to read the brief, plan the architecture and the phases, make design
  decisions with me, write every Claude Code prompt, and review every report before the next step.
- **Claude Code in VS Code** (Claude Sonnet model): to implement everything under strict TDD, run the tests, CI and
  git, and report back.

### Workflow

I used one prompt per phase (setup, schema, auth, events, bookings, frontend core, My Bookings and admin, docs),
across two Claude Code sessions (the second was compacted twice). [CLAUDE.md](CLAUDE.md) gave the working rules for
the repository. I read every report and decided the open questions before continuing.

### Decisions I made

- Money is stored as integer paise.
- CHECK constraints are the last line of defence.
- Booking and cancelling are single conditional atomic updates, proven by concurrency tests.
- Another user's booking answers 404.
- Events that have started are locked against edits (Claude Code raised it, I decided).
- Seats change only through add-seats, booking and cancelling.
- The 500 caused by an unsupported charset had to be fixed.
- A started event that has no bookings can still be deleted.
- From the events phase on, I asked for meaningful tests over a high test count, to save time.

### Where tests caught real problems

- `%` and `_` acted as wildcards in the Prisma search.
- Booking totals overflowed 32 bits, fixed with `BIGINT`.
- NUL characters caused a 500.
- Playwright found a toast covering the Confirm button on phones.
- My Bookings showed a stale list after booking.
- A red commit failed for the wrong reason (it was amended before pushing).
- A wrong bcrypt cost range was caught by its own test.

### Where the AI needed steering

- It could not find the brief PDF, and stopped instead of guessing.
- One prompt got cut off, so it built only that part and asked for the rest.
- Prisma blocked the AI from running `migrate reset`, so I ran it myself.
- Many frontend red commits fail on a missing module rather than an assertion.

### Co-authorship

Every commit was AI-assisted, so every commit carries the `Co-authored-by` trailer.

### Reflection

AI gave me speed and caught edge cases I might have missed. TDD was the guardrail on its output. The decisions and
the review were mine.

The chat history is in [prompts/](prompts/).
