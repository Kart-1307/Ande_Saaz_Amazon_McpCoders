import { createApp, createDefaultDependencies } from './app.js';
import { env } from './config/env.js';
import { logStructured } from './services/logger.js';

const deps = createDefaultDependencies();
const app = createApp(deps);

app.listen(env.port, env.host, () => {
  logStructured('INFO', `Andaaz Se Node/TypeScript API listening on http://${env.host}:${env.port}`, {
    storageBackend: deps.storage.backendName,
    dbBackend: deps.repo.backendName,
  });
});
