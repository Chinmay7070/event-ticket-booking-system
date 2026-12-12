/** Local default that matches docker-compose.yml. CI and other setups override it. */
const DEFAULT_TEST_DATABASE_URL =
  'postgresql://ticket_user:ticket_password@localhost:5432/ticket_booking_test';

/** The connection string of the database the integration tests run against. */
export function resolveTestDatabaseUrl(): string {
  return process.env.TEST_DATABASE_URL ?? DEFAULT_TEST_DATABASE_URL;
}
