import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// Prisma 7 reads the connection string from here instead of schema.prisma.
// Set PRISMA_DB=test to point migrations at the test database.
const url =
  process.env.PRISMA_DB === 'test' ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL;

export default defineConfig({
  schema: 'prisma/schema.prisma',
  // Prisma 7 no longer runs the seed after migrate; `prisma db seed` calls this command.
  migrations: { path: 'prisma/migrations', seed: 'tsx prisma/seed.ts' },
  datasource: { url: url ?? '' },
});
