import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { renderCarouselHtml, CarouselRenderRequest } from './renderer/renderTemplate';

const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '0.0.0.0';
const MAX_BODY_BYTES = Number(process.env.MAX_BODY_BYTES || 2 * 1024 * 1024);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function sendJson(res: http.ServerResponse, status: number, body: unknown) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(payload),
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(payload);
}

class PayloadTooLargeError extends Error {
  constructor() {
    super('Request body too large');
  }
}

export function createRendererServer() {
  const server = http.createServer(async (req, res) => {
    const pathname = new URL(req.url || '/', 'http://localhost').pathname;

    if (req.method === 'GET' && (pathname === '/' || pathname === '/studio')) {
      const studioPath = path.join(__dirname, 'studio.html');
      if (fs.existsSync(studioPath)) {
        const html = fs.readFileSync(studioPath, 'utf8');
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'self' 'unsafe-inline'; img-src 'self' data: https: http:; connect-src *; frame-src 'self' data:;",
        });
        res.end(html);
        return;
      }
    }

    if (req.method === 'GET' && pathname === '/health') {
      return sendJson(res, 200, {
        status: 'ok',
        service: 'insta-renderer',
        templates: ['slide1', 'slide2', 'slide3', 'slide4', 'slide5', 'diagram', 'modern'],
      });
    }

    if (req.method === 'POST' && pathname === '/render') {
      try {
        const chunks: Buffer[] = [];
        let totalBytes = 0;
        for await (const chunk of req) {
          const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          totalBytes += buf.length;
          if (totalBytes > MAX_BODY_BYTES) {
            throw new PayloadTooLargeError();
          }
          chunks.push(buf);
        }
        const raw = Buffer.concat(chunks).toString('utf8');
        const payload = JSON.parse(raw) as CarouselRenderRequest;
        const result = await renderCarouselHtml(payload);
        return sendJson(res, 200, result);
      } catch (err: any) {
        if (err instanceof PayloadTooLargeError) {
          return sendJson(res, 413, { error: err.message });
        }
        const message = err?.message || 'Failed to render carousel';
        const isClientError =
          err instanceof SyntaxError ||
          message.includes('No slides') ||
          message.includes('Unknown slide template') ||
          message.includes('not found');
        if (isClientError) {
          return sendJson(res, 400, { error: message });
        }
        return sendJson(res, 500, { error: 'Failed to render carousel' });
      }
    }

    return sendJson(res, 404, { error: 'Not found' });
  });

  server.requestTimeout = 30_000;
  server.headersTimeout = 10_000;
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const server = createRendererServer();
  server.listen(PORT, HOST, () => {
    console.log(`insta-renderer SSR server listening on http://${HOST}:${PORT}`);
  });
}
