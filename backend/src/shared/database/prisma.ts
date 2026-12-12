import { PrismaPg } from '@prisma/adapter-pg';
import { getConfig } from '../../config/env.js';
import { PrismaClient } from '../../generated/prisma/client.js';

export { PrismaClient };

/**
 * Builds a Prisma client that talks to Postgres through the pg driver adapter
 * (the Prisma 7 way). Scripts such as the seed use this directly; the app
 * uses the shared instance from getPrisma().
 */
export function createPrismaClient(databaseUrl: string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
}

let sharedClient: PrismaClient | undefined;

/** The one client the app uses, created on first use from DATABASE_URL. */
export function getPrisma(): PrismaClient {
  sharedClient ??= createPrismaClient(getConfig().databaseUrl);
  return sharedClient;
}

/** Closes the shared client. Call it on shutdown so the process can exit cleanly. */
export async function disconnectPrisma(): Promise<void> {
  if (!sharedClient) {
    return;
  }
  const client = sharedClient;
  sharedClient = undefined;
  await client.$disconnect();
}
