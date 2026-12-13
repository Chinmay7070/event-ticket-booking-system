# Event Ticket Booking System

A full-stack application for browsing events and booking tickets, built test-first with Express, PostgreSQL and React.

**Work in progress.** The full documentation will be added at the end.

## Local setup

You need Node.js 22.12 or newer, Docker and npm.

### Backend

```bash
# 1. Start Postgres (creates the dev and test databases, waits until healthy)
docker compose up -d --wait

# 2. Install dependencies and create your local env file
cd backend
npm install
cp .env.example .env        # then adjust values if you need to

# 3. Create the tables
npm run db:migrate

# 4. Create the admin user and a few demo events (safe to run again)
npm run db:seed

# 5. Start the API on http://localhost:4000
npm run dev
```

- The admin account comes from `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `backend/.env`. Users cannot register as admin; the seed is the only way to create one.
- `npm test` migrates the separate test database by itself. The tests only ever wipe a database whose name ends in `_test`.
- `npm run db:reset` drops and rebuilds the dev database, then seeds it again. Use it only for local development.

### Frontend

With the API running, in a second terminal:

```bash
cd frontend
npm install
cp .env.example .env        # only needed if the API is not on localhost:4000
npm run dev                 # http://localhost:5173
```

- The dev server must stay on port 5173: it is the origin the backend allows in `CORS_ORIGINS`.
- `npm test` runs against a mock API and needs no backend.
- `npm run test:e2e` drives a real browser against the dev database: a user registers, books and cancels, and the seeded admin creates, edits and deletes an event. It reads the admin login from `backend/.env` and starts both servers if they are not running. The first time, run `npx playwright install chromium`.

The API contract is in [docs/api.md](docs/api.md).

