/**
 * Seed script, run with `npm run db:seed` (Prisma calls it through prisma.config.ts).
 * It creates the admin user from ADMIN_EMAIL / ADMIN_PASSWORD and a few demo
 * events. It is safe to run repeatedly. The logic lives in src/shared/database/seed.ts
 * so it can be tested; this file only wires it to the environment.
 */
import 'dotenv/config';
import { createPrismaClient } from '../src/shared/database/prisma.js';
import { runSeed } from '../src/shared/database/seed.js';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('Seed failed: DATABASE_URL is not set');
  process.exit(1);
}

const prisma = createPrismaClient(databaseUrl);

try {
  await runSeed(prisma, process.env);
  console.log('Seed complete: admin user and demo events are in place.');
} catch (error) {
  // Only the message is printed, never the environment, so no secret can leak here.
  console.error(error instanceof Error ? error.message : 'Seed failed');
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
