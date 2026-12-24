import test from 'node:test';
import assert from 'node:assert/strict';
import { renderCarouselHtml } from './renderer/renderTemplate';

test('renders legacy 5-slide payload with syntax highlighting, QR code, and contributor avatars', async () => {
  const result = await renderCarouselHtml({
    topic: 'spf13/cobra',
    pillar: 'Go Bites',
    tone: 'educational',
    slide1: {
      owner: 'spf13',
      repo: 'cobra',
      stars: '39k',
      bigTitle: 'Cobra',
      highlightedText: 'Go (golang)',
      description: 'Modern Go CLI interactions',
      watchers: 580,
      forks: 2900,
      latestRelease: 'v1.8.1',
      contributorsCount: 280,
      langGoPct: 98.7,
      langOtherPct: 1.3,
      contributorAvatars: ['https://avatars.githubusercontent.com/u/173412?v=4'],
    },
    slide3: {
      headline: 'Standard Library—But Smarter.',
      beforeCode: 'package main\nfunc main() {}',
      afterCode: 'cobra.Command{Use: "hello"}',
      takeaway: 'Scales cleanly.',
    },
    slide5: {
      headline: 'Get Started',
      quickstart: 'go get github.com/spf13/cobra@latest',
      minimalSetup: 'package main',
      resources: [{ label: 'GitHub', url: 'github.com/spf13/cobra' }],
    },
  });

  assert.equal(result.slideCount, 3);
  assert.deepEqual(result.slideIds, ['slide-1', 'slide-2', 'slide-3']);
  assert.equal(result.theme.name, 'go');
  assert.ok(!result.html.includes('[[${slide.beforeCode}]]'));
  assert.ok(result.html.includes('data:image/jpeg;base64,'));
  assert.ok(result.html.includes('data:image/png;base64,')); // QR code data URI
  assert.ok(result.html.includes('SCAN REPO'));
  assert.ok(result.html.includes('https://avatars.githubusercontent.com/u/173412?v=4'));
});

test('renders polymorphic slides including DiagramSlide, Rust theme, PDF and Reel formats', async () => {
  const payload = {
    topic: 'tokio-rs/tokio',
    pillar: 'Rust Systems',
    tone: 'bold',
    slides: [
      {
        type: 'REPO_HERO',
        owner: 'tokio-rs',
        repo: 'tokio',
        stars: '28k',
        bigTitle: 'Tokio',
        highlightedText: 'Rust Async',
        description: 'Asynchronous runtime for Rust',
      },
      {
        type: 'DIAGRAM',
        headline: 'Async Runtime Flow',
        nodes: [
          { id: 'a', label: 'Tasks', kind: 'neutral' },
          { id: 'b', label: 'Reactor', kind: 'primary' },
          { id: 'c', label: 'Executor', kind: 'accent' },
        ],
        edges: [
          { from: 'a', to: 'b', label: 'poll' },
          { from: 'b', to: 'c', label: 'wake' },
        ],
        caption: 'Work-stealing scheduler keeps all cores busy.',
      },
    ],
  };

  const pdfResult = await renderCarouselHtml({ ...payload, format: 'pdf' });
  assert.equal(pdfResult.format, 'pdf');
  assert.ok(pdfResult.html.includes('@page { size: 1080px 1080px; margin: 0; }'));
  assert.ok(pdfResult.html.includes('<svg'));

  const reelResult = await renderCarouselHtml({ ...payload, format: 'reel' });
  assert.equal(reelResult.format, 'reel');
  assert.ok(reelResult.html.includes('class="reel-stage"'));
  assert.ok(reelResult.html.includes('@keyframes slideInUp'));
});

test('sanitizes theme CSS injection, unsafe background URLs, and rejects prototype template keys', async () => {
  const result = await renderCarouselHtml({
    topic: 'CI/CD pipelines',
    pillar: 'Go Bites',
    theme: {
      primary: '#000; }</style><script>alert(1)</script><style>',
      accent: 'url(http://evil.local/x)',
    },
    slide1: {
      bigTitle: 'Safe',
      backgroundImage: 'http://169.254.169.254/latest/meta-data/',
    },
    slide5: {
      headline: 'Done',
    },
  });

  assert.ok(!result.html.includes('<script>'));
  assert.ok(!result.html.includes('169.254.169.254'));
  assert.ok(!result.html.includes('evil.local'));
  assert.ok(!result.html.includes('SCAN REPO')); // "CI/CD pipelines" should not become a GitHub QR

  await assert.rejects(
    () => renderCarouselHtml({ slides: [{ type: 'toString' }] }),
    /Unknown slide template: toString/
  );
});

test('HTTP server handles query strings, unknown templates, and security headers', async () => {
  const { createRendererServer } = await import('./server');
  const server = createRendererServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;

  try {
    const health = await fetch(`http://127.0.0.1:${port}/health?check=1`);
    assert.equal(health.status, 200);
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff');

    const badTemplate = await fetch(`http://127.0.0.1:${port}/render`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slides: [{ type: 'constructor' }] }),
    });
    assert.equal(badTemplate.status, 400);

    const studio = await fetch(`http://127.0.0.1:${port}/studio`);
    assert.equal(studio.status, 200);
    const studioHtml = await studio.text();
    assert.ok(studioHtml.includes('sandbox=""'));
    assert.ok(studio.headers.get('content-security-policy'));
  } finally {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
});
