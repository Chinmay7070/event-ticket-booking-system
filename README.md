# Event Ticket Booking System

A full-stack application for browsing events and booking tickets, built test-first with Express, PostgreSQL and React.

**Work in progress.** The full documentation will be added at the end.

## Local setup (backend)

You need Node.js 20 or newer, Docker and npm.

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
