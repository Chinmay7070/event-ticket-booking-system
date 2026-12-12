import 'dotenv/config';
import { createApp } from './app.js';
import { getConfig } from './config/env.js';
import { disconnectPrisma } from './shared/database/prisma.js';
import { createLogger } from './shared/logger/logger.js';

// getConfig() throws if the environment is invalid, so a misconfigured
// deployment stops here instead of failing on the first request.
const config = getConfig();
const logger = createLogger({ level: config.logLevel });
const app = createApp({ config, logger });

const server = app.listen(config.port, () => {
  logger.info({ port: config.port, env: config.nodeEnv }, 'API listening');
});

/** Stop accepting connections, let in-flight requests finish, then exit. */
function shutdown(signal: string): void {
  logger.info({ signal }, 'Shutting down');
  server.close((error) => {
    // Close the database pool last, once no request can need it any more.
    disconnectPrisma()
      .catch((disconnectError: unknown) => {
        logger.error({ err: disconnectError }, 'Failed to disconnect from the database');
        process.exitCode = 1;
      })
      .finally(() => {
        process.exit(error ? 1 : (process.exitCode ?? 0));
      });
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
