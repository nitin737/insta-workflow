import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderCarouselHtml, CarouselRenderRequest } from './renderer/renderTemplate';

const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '0.0.0.0';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function sendJson(res: http.ServerResponse, status: number, body: unknown) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(payload),
  });
  res.end(payload);
}

export function createRendererServer() {
  return http.createServer(async (req, res) => {
    const url = req.url || '/';

    if (req.method === 'GET' && (url === '/' || url === '/studio')) {
      const studioPath = path.join(__dirname, 'studio.html');
      if (fs.existsSync(studioPath)) {
        const html = fs.readFileSync(studioPath, 'utf8');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html);
        return;
      }
    }

    if (req.method === 'GET' && url === '/health') {
      return sendJson(res, 200, {
        status: 'ok',
        service: 'insta-renderer',
        templates: ['slide1', 'slide2', 'slide3', 'slide4', 'slide5', 'diagram', 'step-code', 'vs-table', 'hook-stat', 'bento-grid', 'modern'],
      });
    }

    if (req.method === 'POST' && url === '/render') {
      try {
        const chunks: Buffer[] = [];
        for await (const chunk of req) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
        const raw = Buffer.concat(chunks).toString('utf8');
        const payload = JSON.parse(raw) as CarouselRenderRequest;
        const result = await renderCarouselHtml(payload);
        return sendJson(res, 200, result);
      } catch (err: any) {
        const message = err?.message || 'Failed to render carousel';
        const status = message.includes('No slides')
          || message.includes("Invalid 'format'")
          || message.includes("Invalid 'aspectRatio'")
          || message.includes('Unknown slide template')
          || err instanceof SyntaxError ? 400 : 500;
        return sendJson(res, status, { error: message });
      }
    }

    return sendJson(res, 404, { error: 'Not found' });
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const server = createRendererServer();
  server.listen(PORT, HOST, () => {
    console.log(`insta-renderer SSR server listening on http://${HOST}:${PORT}`);
  });
}
