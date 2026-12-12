import 'dotenv/config';
import { createApp } from './app.js';
import { getConfig } from './config/env.js';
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
    process.exit(error ? 1 : 0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
