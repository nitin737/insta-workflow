import test from 'node:test';
import assert from 'node:assert/strict';
import { AddressInfo } from 'node:net';
import { renderCarouselHtml } from './renderer/renderTemplate';
import { createRendererServer } from './server';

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

test('omits automatic GitHub QR code for non-repo slides[] decks even when topic contains slash', async () => {
  const result = await renderCarouselHtml({
    topic: 'HTTP/2 vs HTTP/3',
    pillar: 'Backend',
    tone: 'educational',
    slides: [
      {
        type: 'PAIN_CURE',
        headline: 'Why HTTP/3?',
        pain: 'Head-of-line blocking over TCP',
        cure: 'Multiplexed streams over QUIC',
        features: ['0-RTT: faster setup', 'QUIC: UDP-based', 'Migration: survives IP change'],
      },
      {
        type: 'QUICKSTART_CTA',
        headline: 'Try It Today',
        quickstart: 'curl --http3 https://cloudflare-quic.com',
        minimalSetup: 'http3.Server{Addr: ":443"}',
        resources: [{ label: 'RFC 9114', url: 'https://www.rfc-editor.org/rfc/rfc9114' }],
      },
    ],
  });

  assert.equal(result.slideCount, 2);
  assert.ok(!result.html.includes('data:image/png;base64,'));
  assert.ok(!result.html.includes('SCAN REPO'));
});

test('keeps automatic GitHub QR code for slides[] decks that include a REPO_HERO slide', async () => {
  const result = await renderCarouselHtml({
    topic: 'spf13/cobra',
    pillar: 'Go Bites',
    tone: 'educational',
    slides: [
      {
        type: 'REPO_HERO',
        owner: 'spf13',
        repo: 'cobra',
        stars: '39k',
        bigTitle: 'Cobra',
        highlightedText: 'Go',
        description: 'Modern CLI library',
      },
      {
        type: 'QUICKSTART_CTA',
        headline: 'Get Started',
        quickstart: 'go get github.com/spf13/cobra',
        minimalSetup: 'package main',
      },
    ],
  });

  assert.equal(result.slideCount, 2);
  assert.ok(result.html.includes('data:image/png;base64,'));
  assert.ok(result.html.includes('SCAN REPO'));
});

test('renders single format frames for 1:1 and 4:5 (default) using a single frame', async () => {
  const payload = {
    topic: 'spf13/cobra',
    pillar: 'Go Bites',
    tone: 'educational',
    slides: [
      {
        type: 'REPO_HERO',
        owner: 'spf13',
        repo: 'cobra',
        stars: '39k',
        bigTitle: 'Cobra',
        highlightedText: 'Go',
        description: 'CLI library',
      },
      {
        type: 'QUICKSTART_CTA',
        headline: 'Second slide should be omitted for single',
        quickstart: 'go get github.com/spf13/cobra',
        minimalSetup: 'package main',
      },
    ],
  };

  const defaultSingle = await renderCarouselHtml({ ...payload, format: 'single' });
  assert.equal(defaultSingle.format, 'single');
  assert.equal(defaultSingle.aspectRatio, '4:5');
  assert.equal(defaultSingle.width, 1080);
  assert.equal(defaultSingle.height, 1350);
  assert.equal(defaultSingle.slideCount, 1);
  assert.deepEqual(defaultSingle.slideIds, ['slide-1']);
  assert.ok(defaultSingle.html.includes('class="single-frame-stage"'));
  assert.ok(defaultSingle.html.includes('width: 1080px; height: 1350px;'));
  assert.ok(defaultSingle.html.includes('transform: none !important;'));
  assert.ok(!defaultSingle.html.includes('Second slide should be omitted'));

  const squareSingle = await renderCarouselHtml({ ...payload, format: 'single', aspectRatio: '1:1' });
  assert.equal(squareSingle.aspectRatio, '1:1');
  assert.equal(squareSingle.width, 1080);
  assert.equal(squareSingle.height, 1080);
  assert.equal(squareSingle.slideCount, 1);
  assert.ok(squareSingle.html.includes('width: 1080px; height: 1080px;'));
});

test('renders story 9:16 format with >= 250px top and bottom safe zones and no visible guide chrome', async () => {
  const result = await renderCarouselHtml({
    topic: 'Go Channels',
    pillar: 'Go Bites',
    tone: 'educational',
    format: 'story',
    slide1: {
      owner: 'golang',
      repo: 'go',
      stars: '125k',
      bigTitle: 'Channels',
      highlightedText: 'Go',
      description: 'Typed conduits for goroutines',
    },
    slide2: {
      headline: 'Omitted second slide',
    },
  });

  assert.equal(result.format, 'story');
  assert.equal(result.aspectRatio, '9:16');
  assert.equal(result.width, 1080);
  assert.equal(result.height, 1920);
  assert.equal(result.slideCount, 1);
  assert.deepEqual(result.slideIds, ['slide-1']);
  assert.ok(result.html.includes('class="story-stage"'));
  assert.ok(result.html.includes('width: 1080px; height: 1920px;'));
  const storyInnerRule = result.html.match(/\.story-stage \.slide-inner\s*\{([^}]+)\}/);
  assert.ok(storyInnerRule, 'Expected .story-stage .slide-inner CSS rule');
  const topMatch = storyInnerRule[1].match(/padding-top:\s*(\d+)px/);
  const bottomMatch = storyInnerRule[1].match(/padding-bottom:\s*(\d+)px/);
  assert.ok(topMatch && Number(topMatch[1]) >= 250, 'Story padding-top must be >= 250px');
  assert.ok(bottomMatch && Number(bottomMatch[1]) >= 250, 'Story padding-bottom must be >= 250px');
  assert.ok(result.html.includes('.story-stage .slide-footer { bottom: 260px; }'));
  assert.ok(!result.html.includes('Omitted second slide'));
  assert.ok(!result.html.includes('Profile header'));
  assert.ok(!result.html.includes('Reply bar'));
});

test('preserves legacy carousel output shape without new single/story fields or CSS', async () => {
  const result = await renderCarouselHtml({
    topic: 'spf13/cobra',
    slide1: {
      owner: 'spf13',
      repo: 'cobra',
      stars: '39k',
      bigTitle: 'Cobra',
      highlightedText: 'Go',
      description: 'CLI lib',
    },
  });

  assert.equal(result.format, 'carousel');
  assert.equal('aspectRatio' in result, false);
  assert.equal('width' in result, false);
  assert.equal('height' in result, false);
  assert.ok(result.html.includes('class="carousel-sheet"'));
  assert.ok(!result.html.includes('single-frame-stage'));
  assert.ok(!result.html.includes('story-stage'));
  assert.ok(!result.html.includes('padding-top: 260px'));
});

test('POST /render returns 400 on invalid format/aspectRatio combos and 200 for valid story', async () => {
  const server = createRendererServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const storyWrongAspect = await fetch(`${baseUrl}/render`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format: 'story', aspectRatio: '1:1', slide1: { bigTitle: 'Bad' } }),
    });
    assert.equal(storyWrongAspect.status, 400);
    const body1 = await storyWrongAspect.json() as { error: string };
    assert.match(body1.error, /9:16/);

    const singleWrongAspect = await fetch(`${baseUrl}/render`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format: 'single', aspectRatio: '9:16', slide1: { bigTitle: 'Bad' } }),
    });
    assert.equal(singleWrongAspect.status, 400);
    const body2 = await singleWrongAspect.json() as { error: string };
    assert.match(body2.error, /1:1, 4:5/);

    const unknownFormat = await fetch(`${baseUrl}/render`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format: 'banner', slide1: { bigTitle: 'Bad' } }),
    });
    assert.equal(unknownFormat.status, 400);
    const body3 = await unknownFormat.json() as { error: string };
    assert.match(body3.error, /Invalid 'format'/);

    const validStory = await fetch(`${baseUrl}/render`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        format: 'story',
        topic: 'Go Contexts',
        slide1: { owner: 'golang', repo: 'go', bigTitle: 'Context', highlightedText: 'Go', description: 'Cancel safely' },
      }),
    });
    assert.equal(validStory.status, 200);
    const body4 = await validStory.json() as {
      format: string; aspectRatio: string; width: number; height: number; slideCount: number; slideIds: string[];
    };
    assert.equal(body4.format, 'story');
    assert.equal(body4.aspectRatio, '9:16');
    assert.equal(body4.width, 1080);
    assert.equal(body4.height, 1920);
    assert.equal(body4.slideCount, 1);
    assert.deepEqual(body4.slideIds, ['slide-1']);

    const carouselWithAspect = await fetch(`${baseUrl}/render`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format: 'carousel', aspectRatio: '4:5', slide1: { bigTitle: 'Bad' } }),
    });
    assert.equal(carouselWithAspect.status, 400);
    const body5 = await carouselWithAspect.json() as { error: string };
    assert.match(body5.error, /only to 'single' and 'story'/);

    const nonStringAspect = await fetch(`${baseUrl}/render`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format: 'story', aspectRatio: 916, slide1: { bigTitle: 'Bad' } }),
    });
    assert.equal(nonStringAspect.status, 400);
    const body6 = await nonStringAspect.json() as { error: string };
    assert.match(body6.error, /expected string/);

    const unknownTemplate = await fetch(`${baseUrl}/render`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slides: [{ type: 'nonexistent' }] }),
    });
    assert.equal(unknownTemplate.status, 400);
    const body7 = await unknownTemplate.json() as { error: string };
    assert.match(body7.error, /Unknown slide template/);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
});

test('renders PAIN_CURE and DEEP_DIVE_GRID as single-frame #slide-1 (1 / 1) without Swipe CTA', async () => {
  const singlePainCure = await renderCarouselHtml({
    topic: 'Go Error Handling',
    format: 'single',
    aspectRatio: '4:5',
    slides: [
      {
        type: 'PAIN_CURE',
        headline: 'Stop Ignoring Errors',
        pain: 'Silent failures',
        cure: 'Explicit error wrapping',
        features: ['errors.Is', 'errors.As', 'fmt.Errorf(%w)'],
      },
    ],
  });
  assert.deepEqual(singlePainCure.slideIds, ['slide-1']);
  assert.ok(singlePainCure.html.includes('id="slide-1"'));
  assert.ok(singlePainCure.html.includes('1 / 1'));
  assert.ok(!singlePainCure.html.includes('id="slide-2"'));
  assert.ok(!singlePainCure.html.includes('Swipe →'));
  assert.ok(singlePainCure.html.includes('Save Post 🔖'));

  const storyGrid = await renderCarouselHtml({
    topic: 'Go Concurrency',
    format: 'story',
    slides: [
      {
        type: 'DEEP_DIVE_GRID',
        headline: '3 Patterns',
        footerAction: 'Swipe →',
        points: [{ title: 'Worker Pool', desc: 'Bound concurrency' }],
      },
    ],
  });
  assert.deepEqual(storyGrid.slideIds, ['slide-1']);
  assert.ok(storyGrid.html.includes('id="slide-1"'));
  assert.ok(storyGrid.html.includes('1 / 1'));
  assert.ok(!storyGrid.html.includes('id="slide-4"'));
  assert.ok(!storyGrid.html.includes('Swipe →'));
  assert.ok(!storyGrid.html.includes('class="footer-action"'));
});

test('DiagramSlide clips arrows to box edges and Slide5 infers non-Go code tab labels', async () => {
  const result = await renderCarouselHtml({
    topic: 'Token Bucket',
    pillar: 'Architecture',
    slides: [
      {
        type: 'DIAGRAM',
        headline: 'Request Flow',
        nodes: [
          { id: 'a', label: 'Client', kind: 'neutral' },
          { id: 'b', label: 'Bucket', kind: 'primary' },
          { id: 'c', label: '200 OK', kind: 'accent' },
          { id: 'd', label: '429', kind: 'neutral' },
        ],
        edges: [
          { from: 'a', to: 'b', label: 'Request' },
          { from: 'b', to: 'c', label: 'Allow' },
        ],
      },
      {
        type: 'QUICKSTART_CTA',
        headline: 'Enable Caching',
        quickstart: 'docker buildx build .',
        minimalSetup: 'FROM node:22-alpine\nCOPY package*.json ./',
        language: 'go',
      },
      {
        type: 'QUICKSTART_CTA',
        headline: 'Use SQL',
        minimalSetup: 'CREATE INDEX idx_users_email ON users(email);',
      },
      {
        type: 'QUICKSTART_CTA',
        headline: 'Try Note',
        minimalSetup: 'Export all intermediate layers across CI builds.',
      },
    ],
  });

  // Edge labels render inside dark pill rects AFTER node rects so labels are never occluded
  assert.ok(result.html.includes('fill="#0B0F19"'));
  assert.ok(result.html.includes('>Request</text>'));
  assert.ok(result.html.includes('>Allow</text>'));
  const nodeIdx = result.html.indexOf('rx="14"');
  const labelIdx = result.html.indexOf('class="diagram-edge-label"');
  assert.ok(nodeIdx !== -1 && labelIdx > nodeIdx, 'Expected edge labels rendered after nodes');
  // Non-Go tab labels inferred accurately (no misleading main.go)
  assert.ok(result.html.includes('<div class="code-tab">Dockerfile</div>'));
  assert.ok(result.html.includes('<div class="code-tab">query.sql</div>'));
  assert.ok(result.html.includes('<div class="code-tab">snippet</div>'));
  assert.ok(!result.html.includes('<div class="code-tab">main.go</div>'));
  // Horizontal edge a -> b stops cleanly outside box rects (a right=393.33, b left=466.67) and diagonal edge b -> c is present
  const lines = [...result.html.matchAll(/<line[^>]*x1="([^"]+)" y1="([^"]+)" x2="([^"]+)" y2="([^"]+)"/g)];
  assert.equal(lines.length, 2, 'Expected 2 SVG edge lines');
  const x1 = Number(lines[0][1]);
  const x2 = Number(lines[0][3]);
  assert.ok(x1 > 393.34 && x2 < 466.66, `Expected horizontal edge clipped outside boxes, got x1=${x1}, x2=${x2}`);
  const bToCY1 = Number(lines[1][2]);
  const bToCY2 = Number(lines[1][4]);
  assert.ok(bToCY2 > bToCY1, `Expected cross-row edge b -> c moving downward, got y1=${bToCY1}, y2=${bToCY2}`);
});

test('Slide5 respects explicit language, avoids Dockerfile/terminal collisions, handles fileName and non-string props, and sanitizes CSS', async () => {
  const result = await renderCarouselHtml({
    topic: 'Polyglot Snippets',
    pillar: 'Go Bites',
    theme: {
      primary: 'red}</style><script>alert(1)</script>',
    },
    slides: [
      {
        type: 'QUICKSTART_CTA',
        headline: 'SQL Select',
        minimalSetup: 'SELECT * FROM users WHERE id = 1;',
        language: 'sql',
      },
      {
        type: 'QUICKSTART_CTA',
        headline: 'Python Import',
        minimalSetup: 'from pathlib import Path\nprint(Path("."))',
        language: 'python',
      },
      {
        type: 'QUICKSTART_CTA',
        headline: 'TS Export',
        minimalSetup: 'export const answer = 42;',
        language: 'typescript',
      },
      {
        type: 'QUICKSTART_CTA',
        headline: 'Go Receiver',
        minimalSetup: 'func (s *Server) Start() {}',
      },
      {
        type: 'QUICKSTART_CTA',
        headline: 'YAML Workflow',
        minimalSetup: 'jobs:\n  build:\n    steps:\n      - name: Test',
      },
      {
        type: 'QUICKSTART_CTA',
        headline: 'Shell Cmd',
        minimalSetup: 'curl -sf https://example.com/health',
      },
      {
        type: 'QUICKSTART_CTA',
        headline: 'Explicit File',
        minimalSetup: 'print("hi")',
        fileName: 'deploy.py',
        language: 'PYTHON',
      },
      {
        type: 'QUICKSTART_CTA',
        headline: 'Bad Types',
        minimalSetup: 123 as unknown as string,
        language: 456 as unknown as string,
        fileName: {} as unknown as string,
        backgroundImage: "https://evil.test/x.jpg');background:url('http://169.254.169.254",
      },
    ],
  });

  // Theme injection neutralized (no script breakout)
  assert.ok(!result.html.includes('<script>alert(1)</script>'));
  // SlideWrapper cover/scrim & :where base contrast rules present without clobbering variant CSS
  assert.ok(result.html.includes('background-size:cover'));
  assert.ok(result.html.includes('background-repeat:no-repeat'));
  assert.ok(result.html.includes('linear-gradient('));
  assert.ok(result.html.includes(':where(.s2-card)'));
  assert.ok(result.html.includes(':where(.slide-badge)'));
  // Disallowed CSS quote/paren backgroundImage dropped
  assert.ok(!result.html.includes('169.254.169.254'));
  // Slide5 tab labels accurate
  assert.ok(result.html.includes('<div class="code-tab">query.sql</div>'));
  assert.ok(result.html.includes('<div class="code-tab">main.py</div>'));
  assert.ok(result.html.includes('<div class="code-tab">index.ts</div>'));
  assert.ok(result.html.includes('<div class="code-tab">main.go</div>'));
  assert.ok(result.html.includes('<div class="code-tab">workflow.yml</div>'));
  assert.ok(result.html.includes('<div class="code-tab">terminal.sh</div>'));
  assert.ok(result.html.includes('<div class="code-tab">deploy.py</div>'));
});

test('embeds active bundled woff2 @font-face rules only, zero bytes for system-mono, and zero external link tags (REQ-06, INV-3)', async () => {
  const baseSlides = [
    {
      type: 'PAIN_CURE',
      headline: 'Font Parity',
      pain: 'Missing fonts under network guard',
      cure: 'Inline base64 woff2 subsets',
      features: ['Offline safe'],
    },
  ];

  const spaceResult = await renderCarouselHtml({
    topic: 'Font Test',
    slides: baseSlides,
    brand: { fontPair: 'space-jetbrains' },
  });
  assert.equal(spaceResult.theme.fontPair, 'space-jetbrains');
  assert.ok(spaceResult.html.includes("font-family: 'Space Grotesk'"));
  assert.ok(spaceResult.html.includes("font-family: 'JetBrains Mono'"));
  assert.ok(!spaceResult.html.includes("font-family: 'Lora'"));
  assert.ok(spaceResult.html.includes('data:font/woff2;base64,'));
  assert.ok(!/<link[^>]+href=["']https?:\/\//i.test(spaceResult.html));
  assert.ok(spaceResult.html.includes('--font-headings:'));
  assert.ok(spaceResult.html.includes('--font-body:'));
  assert.ok(spaceResult.html.includes('--font-mono:'));
  assert.ok(spaceResult.html.includes('--brand-radial-primary:'));
  assert.ok(spaceResult.html.includes('--brand-radial-secondary:'));

  const editorialResult = await renderCarouselHtml({
    topic: 'Font Test',
    slides: baseSlides,
    brand: { fontPair: 'editorial-mono' },
  });
  assert.equal(editorialResult.theme.fontPair, 'editorial-mono');
  assert.ok(editorialResult.html.includes("font-family: 'Lora'"));
  assert.ok(editorialResult.html.includes("font-family: 'JetBrains Mono'"));
  assert.ok(!editorialResult.html.includes("font-family: 'Space Grotesk'"));
  assert.ok(editorialResult.html.includes('data:font/woff2;base64,'));
  assert.ok(!/<link[^>]+href=["']https?:\/\//i.test(editorialResult.html));

  const systemResult = await renderCarouselHtml({
    topic: 'Font Test',
    slides: baseSlides,
    brand: { fontPair: 'system-mono' },
  });
  assert.equal(systemResult.theme.fontPair, 'system-mono');
  assert.ok(!systemResult.html.includes('@font-face'));
  assert.ok(!systemResult.html.includes('data:font/woff2;base64,'));
  assert.ok(!/<link[^>]+href=["']https?:\/\//i.test(systemResult.html));
});

test('renders 36x36 header logo for valid raster data URLs and omits invalid logos (REQ-05, INV-2)', async () => {
  const validLogo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const withLogo = await renderCarouselHtml({
    topic: 'Logo Test',
    slides: [
      {
        type: 'PAIN_CURE',
        headline: 'Logo In Header',
        pain: 'None',
        cure: 'Clean brand presence',
      },
    ],
    brand: { logoDataUrl: validLogo, isCustom: true, bgStyle: 'grid' },
  });
  assert.ok(withLogo.html.includes('class="slide-header-left"'));
  assert.ok(withLogo.html.includes(`<img class="slide-header-logo" src="${validLogo}" alt=""/>`));
  assert.ok(withLogo.html.includes('width: 36px;'));
  assert.ok(withLogo.html.includes('height: 36px;'));

  const oversized = `data:image/png;base64,${'A'.repeat(512 * 1024)}`;
  for (const badLogo of [
    'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
    'data:image/svg+xml;base64,PHN2Zz4=',
    'https://evil.example/logo.png',
    'data:image/png;base64,abc"><script>alert(1)</script>',
    oversized,
  ]) {
    const res = await renderCarouselHtml({
      topic: 'Bad Logo Test',
      slides: [{ type: 'PAIN_CURE', headline: 'No Bad Logo', pain: 'x', cure: 'y' }],
      brand: { logoDataUrl: badLogo },
    });
    assert.ok(!res.html.includes('slide-header-logo" src='), `Expected invalid logo omitted: ${badLogo.slice(0, 40)}`);
    assert.ok(!res.html.includes('<script>alert(1)</script>'));
  }
});

test('applies custom Brand Kit bgStyle CSS and omits default raster background (REQ-07)', async () => {
  for (const bgStyle of ['solid', 'grid', 'radial'] as const) {
    const res = await renderCarouselHtml({
      topic: `BG ${bgStyle}`,
      theme: {
        primary: '#0D0B18',
        secondary: '#18142B',
        accent: '#8B5CF6',
        neon: '#22D3EE',
      },
      brand: {
        name: 'Neural Lab',
        handle: '@neural.lab',
        bgStyle,
        fontPair: 'space-jetbrains',
        isCustom: true,
      },
      slides: [{ type: 'DEEP_DIVE_GRID', headline: 'Brand Test', points: [{ title: 'A', desc: 'B' }] }],
    });
    assert.equal(res.theme.bgStyle, bgStyle);
    assert.ok(res.html.includes(`class="slide-inner slide-inner--bg-${bgStyle}"`));
    assert.ok(res.html.includes('background-color:var(--color-primary)'));
    assert.ok(!res.html.includes('data:image/jpeg;base64,'), 'Custom Brand Kit must omit default raster bg');
    assert.ok(res.html.includes('@neural.lab'));
    assert.ok(res.html.includes('.slide-inner.slide-inner--bg-solid'));
    const gridRule = res.html.match(/\.slide-inner\.slide-inner--bg-grid\s*\{([^}]+)\}/);
    assert.ok(gridRule, 'Expected .slide-inner.slide-inner--bg-grid CSS rule');
    assert.match(gridRule[1], /background-position:\s*0\s+0\s*!important/);
    const radialRule = res.html.match(/\.slide-inner\.slide-inner--bg-radial\s*\{([^}]+)\}/);
    assert.ok(radialRule, 'Expected .slide-inner.slide-inner--bg-radial CSS rule');
    assert.match(radialRule[1], /background-size:\s*cover\s*!important/);
    assert.match(radialRule[1], /background-position:\s*center\s*!important/);
    assert.match(radialRule[1], /background-repeat:\s*no-repeat\s*!important/);
  }
});

test('overrides single ctaFooter, forces empty story CTA, and respects carousel non-final Swipe rule (REQ-08, INV-4)', async () => {
  const singleCustom = await renderCarouselHtml({
    topic: 'Single Brand CTA',
    format: 'single',
    aspectRatio: '4:5',
    brand: { ctaFooter: 'Read docs →', bgStyle: 'grid', isCustom: true },
    slides: [{ type: 'PAIN_CURE', headline: 'Custom CTA', pain: 'Old', cure: 'New' }],
  });
  assert.ok(singleCustom.html.includes('Read docs →'));
  assert.ok(singleCustom.html.includes('slide-inner--bg-grid'));
  assert.ok(!singleCustom.html.includes('Save Post 🔖'));

  const singleBlank = await renderCarouselHtml({
    topic: 'Single Default CTA',
    format: 'single',
    brand: { ctaFooter: '   ' },
    slides: [{ type: 'PAIN_CURE', headline: 'Default CTA', pain: 'Old', cure: 'New' }],
  });
  assert.ok(singleBlank.html.includes('Save Post 🔖'));

  const storyCustom = await renderCarouselHtml({
    topic: 'Story Empty CTA',
    format: 'story',
    brand: { ctaFooter: 'Read docs →' },
    slides: [{ type: 'PAIN_CURE', headline: 'No CTA', pain: 'Old', cure: 'New', footerAction: 'Tap me' }],
  });
  assert.ok(!storyCustom.html.includes('Read docs →'));
  assert.ok(!storyCustom.html.includes('Tap me'));
  assert.ok(!storyCustom.html.includes('class="footer-action"'));

  const carouselSwipe = await renderCarouselHtml({
    topic: 'Carousel Swipe Rule',
    format: 'carousel',
    brand: { ctaFooter: 'Swipe →' },
    slides: [
      { type: 'PAIN_CURE', headline: 'Slide 1', pain: 'a', cure: 'b' },
      { type: 'DEEP_DIVE_GRID', headline: 'Slide 2', points: [{ title: 't', desc: 'd' }] },
    ],
  });
  const footerActionMatches = carouselSwipe.html.match(/class="footer-action"/g) ?? [];
  assert.equal(footerActionMatches.length, 1, 'Swipe → should render only on non-final slide');
});

test('server emits zero browser CORS headers on /render and /health (INV-5)', async () => {
  const server = createRendererServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    const healthRes = await fetch(`${baseUrl}/health`, {
      headers: { Origin: 'http://localhost:3000' },
    });
    assert.equal(healthRes.headers.get('access-control-allow-origin'), null);

    const renderRes = await fetch(`${baseUrl}/render`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000' },
      body: JSON.stringify({ slide1: { bigTitle: 'No CORS' } }),
    });
    assert.equal(renderRes.status, 200);
    assert.equal(renderRes.headers.get('access-control-allow-origin'), null);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
});
