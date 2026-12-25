import { loadConfig } from './src/config.js';
import { createApp } from './src/http/app.js';

const config = loadConfig();
const app = createApp(config);
app.server.listen(config.port, () => console.log('HaorBoard listening on ' + config.port));

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => app.close().then(() => process.exit(0)));
}
