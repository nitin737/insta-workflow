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
