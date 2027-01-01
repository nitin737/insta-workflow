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
  assert.ok(pdfResult.html.includes('@page { size: 1080px 1350px; margin: 0; }'));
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

test('defaults carousel format to 4:5 (1080x1350) while allowing explicit 1:1', async () => {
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
  assert.equal(result.aspectRatio, '4:5');
  assert.equal(result.width, 1080);
  assert.equal(result.height, 1350);
  assert.ok(result.html.includes('class="carousel-sheet"'));
  assert.ok(result.html.includes('width: 1080px; height: 1350px;'));
  assert.ok(!result.html.includes('single-frame-stage'));
  assert.ok(!result.html.includes('story-stage'));
  assert.ok(!result.html.includes('padding-top: 260px'));

  const squareResult = await renderCarouselHtml({
    topic: 'spf13/cobra',
    aspectRatio: '1:1',
    slide1: {
      owner: 'spf13',
      repo: 'cobra',
      stars: '39k',
      bigTitle: 'Cobra',
      highlightedText: 'Go',
      description: 'CLI lib',
    },
  });
  assert.equal(squareResult.aspectRatio, '1:1');
  assert.equal(squareResult.width, 1080);
  assert.equal(squareResult.height, 1080);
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
      body: JSON.stringify({ format: 'carousel', aspectRatio: '9:16', slide1: { bigTitle: 'Bad' } }),
    });
    assert.equal(carouselWithAspect.status, 400);
    const body5 = await carouselWithAspect.json() as { error: string };
    assert.match(body5.error, /1:1, 4:5/);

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

  // Edge labels render inside theme-aware pill rects AFTER node rects so labels are never occluded
  assert.ok(result.html.includes('fill="var(--diagram-pill-bg, #0B0F19)"'));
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
  // Layered LR edges progress cleanly left-to-right (a -> b -> c) with clipped endpoints
  const lines = [...result.html.matchAll(/<line[^>]*x1="([^"]+)" y1="([^"]+)" x2="([^"]+)" y2="([^"]+)"/g)];
  assert.equal(lines.length, 2, 'Expected 2 SVG edge lines');
  const aToBX1 = Number(lines[0][1]);
  const aToBX2 = Number(lines[0][3]);
  const bToCX1 = Number(lines[1][1]);
  const bToCX2 = Number(lines[1][3]);
  assert.ok(aToBX2 > aToBX1, `Expected LR edge a -> b moving right, got x1=${aToBX1}, x2=${aToBX2}`);
  assert.ok(bToCX2 > bToCX1 && bToCX1 > aToBX2, `Expected LR edge b -> c in next lane, got bToCX1=${bToCX1}, bToCX2=${bToCX2}`);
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

test('renders STEP_CODE, VS_TABLE, and HOOK_STAT across carousel, single, and story with Brand Kit parity (REQ-11, REQ-13, INV-2..4)', async () => {
  const validLogo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const v2Slides = [
    {
      type: 'STEP_CODE',
      stepNumber: 2,
      headline: 'Configure Timeout',
      instruction: 'Bound outbound HTTP calls.',
      code: 'client := &http.Client{Timeout: 5 * time.Second}',
      language: 'go',
      note: 'Avoid default infinite wait.',
    },
    {
      type: 'VS_TABLE',
      headline: 'REST vs gRPC',
      optionALabel: 'REST',
      optionBLabel: 'gRPC',
      rows: [
        { criterion: 'Payload', optionA: 'JSON', optionB: 'Protobuf', winner: 'B' },
        { criterion: 'Debug', optionA: 'curl', optionB: 'grpcurl', winner: 'TIE' },
      ],
      verdict: 'Use gRPC internally.',
    },
    {
      type: 'HOOK_STAT',
      variant: 'quote',
      kicker: 'PRINCIPLE',
      value: 'Make the zero value useful.',
      headline: 'Design APIs that work without boilerplate.',
      attribution: 'Go Proverbs',
    },
  ];

  const carouselRes = await renderCarouselHtml({
    topic: 'Go v2 Archetypes',
    format: 'carousel',
    brand: {
      handle: '@go_team',
      logoDataUrl: validLogo,
      bgStyle: 'radial',
      fontPair: 'editorial-mono',
      isCustom: true,
    },
    slides: v2Slides,
  });
  assert.equal(carouselRes.slideCount, 3);
  assert.deepEqual(carouselRes.slideIds, ['slide-1', 'slide-2', 'slide-3']);
  assert.ok(carouselRes.html.includes('STEP 2'));
  assert.ok(carouselRes.html.includes('Configure Timeout'));
  assert.ok(carouselRes.html.includes('REST vs gRPC'));
  assert.ok(carouselRes.html.includes('vs-winner-badge'));
  assert.ok(carouselRes.html.includes('Make the zero value useful.'));
  assert.ok(carouselRes.html.includes('Go Proverbs'));
  assert.ok(carouselRes.html.includes('slide-header-logo'));
  assert.ok(carouselRes.html.includes("font-family: 'Lora'"));
  assert.ok(carouselRes.html.includes('slide-inner--bg-radial'));

  for (const block of v2Slides) {
    const singleRes = await renderCarouselHtml({
      topic: 'Single Check',
      format: 'single',
      aspectRatio: '4:5',
      brand: { logoDataUrl: validLogo, ctaFooter: 'Save Checklist', isCustom: true, bgStyle: 'solid' },
      slides: [block],
    });
    assert.equal(singleRes.slideCount, 1);
    assert.ok(singleRes.html.includes('1 / 1'));
    assert.ok(singleRes.html.includes('Save Checklist'));
    assert.ok(singleRes.html.includes('slide-header-logo'));
    assert.ok(singleRes.html.includes('slide-inner--bg-solid'));

    const storyRes = await renderCarouselHtml({
      topic: 'Story Check',
      format: 'story',
      brand: { logoDataUrl: validLogo, ctaFooter: 'Should Not Render', isCustom: true, bgStyle: 'grid' },
      slides: [block],
    });
    assert.equal(storyRes.slideCount, 1);
    assert.ok(storyRes.html.includes('1 / 1'));
    assert.ok(!storyRes.html.includes('Should Not Render'));
    assert.ok(!storyRes.html.includes('class="footer-action"'));
    assert.ok(storyRes.html.includes('slide-header-logo'));
    assert.ok(storyRes.html.includes('slide-inner--bg-grid'));
  }

  // Standalone STEP_CODE must ship its own code header/dot CSS and wrap long lines via Shiki
  const standaloneStep = await renderCarouselHtml({
    topic: 'Standalone Step',
    format: 'single',
    slides: [v2Slides[0]],
  });
  assert.ok(standaloneStep.html.includes('.step-code-block .code-block-header'));
  assert.ok(standaloneStep.html.includes('.step-code-block .code-dots'));
  assert.ok(standaloneStep.html.includes('.step-code-block .dot-red'));
  assert.ok(standaloneStep.html.includes('overflow-x: hidden;'));
  assert.ok(standaloneStep.html.includes('white-space: pre-wrap;'));
  assert.ok(standaloneStep.html.includes('class="shiki'));

  // Standalone VS_TABLE must ship .accent-line, header word wrapping, and WIN/TIE badges
  const standaloneVs = await renderCarouselHtml({
    topic: 'Standalone VS',
    format: 'single',
    slides: [v2Slides[1]],
  });
  assert.ok(standaloneVs.html.includes('.vs-table-header .accent-line'));
  assert.ok(standaloneVs.html.includes('overflow-wrap: break-word'));
  assert.ok(standaloneVs.html.includes('>WIN</span>'));
  assert.ok(standaloneVs.html.includes('>TIE</span>'));
});

test('renders Option C Refined Obsidian Bento with Shiki-style diff, Bento grid, >=24px code, and preserved Slide1', async () => {
  const result = await renderCarouselHtml({
    topic: 'spf13/cobra',
    pillar: 'Go Bites',
    slides: [
      {
        type: 'REPO_HERO',
        owner: 'spf13',
        repo: 'cobra',
        stars: '39k',
        bigTitle: 'Cobra',
        highlightedText: 'Go (golang)',
        description: 'Modern Go CLI library',
      },
      {
        type: 'CODE_DIFF',
        headline: 'Replace manual flags',
        beforeCode: 'package main\nfunc main() {\n  flag.Parse()\n}',
        afterCode: 'package main\nfunc main() {\n  rootCmd.Execute()\n}',
        takeaway: 'Scales cleanly.',
      },
      {
        type: 'DEEP_DIVE_GRID',
        headline: 'Built for production CLIs',
        points: [
          { title: 'Viper', desc: 'Config integration' },
          { title: 'Suggestions', desc: 'Typo hints' },
          { title: 'Autocomplete', desc: '4 shells' },
        ],
      },
    ],
  });

  // Slide 1 layout preserved
  assert.ok(result.html.includes('github-pill-header'));
  assert.ok(result.html.includes('github-hero-center'));
  assert.ok(result.html.includes('github-contributors-container'));
  // Option C tokens & >=24px code floor
  assert.ok(result.html.includes('--code-font-size: 1.5rem;'));
  assert.ok(result.html.includes('--border-hairline: #222D40;'));
  assert.ok(result.html.includes('slide-progress-track'));
  // Real SSR Shiki diff window with line numbers
  assert.ok(result.html.includes('shiki-window shiki-window--line-numbers'));
  assert.ok(result.html.includes('class="shiki'));
  assert.ok(result.html.includes('diff remove'));
  assert.ok(result.html.includes('diff add'));
  assert.ok(result.html.includes('class="takeaway-pill"'));
  // Asymmetric Bento grid
  assert.ok(result.html.includes('class="bento-grid"'));
  assert.ok(result.html.includes('bento-cell--featured'));
});

test('supports Editorial Theme System presets (obsidian-bento, matte-dark, editorial-paper) and Shiki themes', async () => {
  const sampleSlides = [
    {
      type: 'STEP_CODE',
      stepNumber: 1,
      headline: 'Focus & Diff',
      code: 'ctx := context.Background() // [!code focus]\nclient := &http.Client{} // [!code ++]',
      language: 'go',
    },
  ];

  const paper = await renderCarouselHtml({
    topic: 'Paper Light',
    brand: { themePreset: 'editorial-paper', isCustom: true },
    slides: sampleSlides,
  });
  assert.equal(paper.theme.themePreset, 'editorial-paper');
  assert.ok(paper.html.includes('data-theme-preset="editorial-paper"'));
  assert.ok(paper.html.includes('#F5F3EE'));
  assert.ok(paper.html.includes('#111318'));
  assert.ok(paper.html.includes("font-family: 'Lora'"));
  assert.ok(paper.html.includes('github-light'));
  assert.ok(paper.html.includes('has-focused'));
  assert.ok(paper.html.includes('diff add'));

  const matte = await renderCarouselHtml({
    topic: 'Matte Dark',
    brand: { themePreset: 'matte-dark', isCustom: true },
    slides: sampleSlides,
  });
  assert.equal(matte.theme.themePreset, 'matte-dark');
  assert.ok(matte.html.includes('data-theme-preset="matte-dark"'));
  assert.ok(matte.html.includes('#0C0E12'));
  assert.ok(matte.html.includes('#232730'));
  assert.ok(matte.html.includes('github-dark'));
  assert.ok(matte.html.includes('--radius-card: 8px;'));
});

test('renders BENTO_GRID asymmetric archetype (stat, checklist, snippet) and layered DiagramSlide with role icons', async () => {
  const res = await renderCarouselHtml({
    topic: 'System Blueprint',
    slides: [
      {
        type: 'BENTO_GRID',
        headline: 'High-Save Reference',
        cells: [
          { kind: 'stat', label: 'P99 WIN', value: '3.4×', title: 'Faster tail', detail: 'With pooling' },
          { kind: 'checklist', label: 'RULES', title: 'Ship Checks', items: ['Timeouts', 'Retries'] },
          { kind: 'snippet', label: 'GO', title: 'Client', language: 'go', code: 'c := &http.Client{Timeout: 5 * time.Second}', showLineNumbers: true },
        ],
        caption: 'Save this card.',
      },
      {
        type: 'DIAGRAM',
        headline: 'Top-Bottom Layered Flow',
        direction: 'TB',
        nodes: [
          { id: 'u', label: 'Browser', role: 'client' },
          { id: 'a', label: 'Gateway', role: 'api' },
          { id: 'c', label: 'Redis', role: 'cache' },
          { id: 'q', label: 'Kafka', role: 'queue' },
          { id: 'd', label: 'Postgres', role: 'db' },
        ],
        edges: [
          { from: 'u', to: 'a', label: 'HTTPS' },
          { from: 'a', to: 'c', label: 'GET' },
          { from: 'a', to: 'q', label: 'PUB' },
          { from: 'q', to: 'd', label: 'WRITE' },
          { from: 'd', to: 'a', label: 'SYNC' }, // cycle safety check
        ],
      },
    ],
  });

  assert.ok(res.html.includes('bento-ref-grid--3'));
  assert.ok(res.html.includes('bento-ref-card--stat'));
  assert.ok(res.html.includes('bento-ref-card--checklist'));
  assert.ok(res.html.includes('bento-ref-card--snippet'));
  assert.ok(res.html.includes('data-direction="TB"'));
  for (const role of ['client', 'api', 'cache', 'queue', 'db']) {
    assert.ok(res.html.includes(`data-role-icon="${role}"`), `Missing icon for ${role}`);
  }
  assert.ok(res.html.includes('font-size="19"') || res.html.includes('font-size="18"'));
});

test('HOOK_STAT renders bleed-off watermark + 10-block waffle gauge for 0-100% stats and auto-splits legacy prose', async () => {
  const res = await renderCarouselHtml({
    topic: 'Go Contexts',
    slides: [
      {
        type: 'HOOK_STAT',
        variant: 'stat',
        kicker: 'TUTORIAL',
        value: '90% of goroutine leaks in microservices stem from missing context cancellation boundaries.',
        headline: 'Mastering context.WithTimeout & propagation',
      },
      {
        type: 'HOOK_STAT',
        variant: 'stat',
        kicker: 'BENCHMARK',
        value: '10×',
        headline: 'Faster binary framing.',
      },
      {
        type: 'HOOK_STAT',
        variant: 'stat',
        kicker: 'SPIKE',
        value: '140%',
        headline: 'Out-of-range percent omits waffle gauge.',
      },
    ],
  });

  assert.ok(res.html.includes('hook-stat-wm-frame'));
  assert.ok(res.html.includes('hook-stat-watermark">90<'));
  assert.ok(res.html.includes('hook-stat-waffle'));
  assert.ok(res.html.includes('<strong>9 / 10</strong>'));
  assert.ok(res.html.includes('<span>90%</span>'));
  assert.ok(res.html.includes('hook-stat-sub-chip'));
  assert.ok(res.html.includes('Mastering context.WithTimeout &amp; propagation'));
  const litCells = res.html.match(/hook-stat-waffle-cell is-lit/g) ?? [];
  assert.equal(litCells.length, 9, 'Only the 90% slide should render 9 lit waffle cells');
  const allWaffleGrids = res.html.match(/class="hook-stat-waffle"/g) ?? [];
  assert.equal(allWaffleGrids.length, 1, '10× and 140% must omit the waffle gauge');
});
