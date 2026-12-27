import { createServer } from 'node:http';
import { createApp } from './app.js';

const port = Number(process.env.VIDEO_RENDERER_PORT || 3002);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('VIDEO_RENDERER_PORT must be a valid TCP port');
}

const app = createApp();
const server = createServer(app);
server.listen(port, '0.0.0.0', () => {
  console.log(`video-renderer listening on port ${port}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => {
      app.locals.close();
      process.exit(0);
    });
  });
}
