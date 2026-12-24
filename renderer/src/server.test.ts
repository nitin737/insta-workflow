import test from 'node:test';
import assert from 'node:assert/strict';
import { renderCarouselHtml } from './renderer/renderTemplate';

test('renders legacy 5-slide payload with syntax highlighting and theme variables', () => {
  const result = renderCarouselHtml({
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
    },
    slide3: {
      headline: 'Standard Library—But Smarter.',
      beforeCode: 'package main\nfunc main() {}',
      afterCode: 'cobra.Command{Use: "hello"}',
      takeaway: 'Scales cleanly.',
    },
  });

  assert.equal(result.slideCount, 2);
  assert.deepEqual(result.slideIds, ['slide-1', 'slide-2']);
  assert.equal(result.theme.name, 'go');
  assert.ok(result.html.includes('id="slide-1"'));
  assert.ok(result.html.includes('id="slide-2"'));
  // Ensure Prism syntax highlighter actually highlighted tokens instead of leaving Thymeleaf placeholders
  assert.ok(!result.html.includes('[[${slide.beforeCode}]]'));
  assert.ok(result.html.includes('package'));
  // Ensure inline base64 background asset is embedded
  assert.ok(result.html.includes('data:image/jpeg;base64,'));
});

test('renders polymorphic slides including DiagramSlide and Rust theme', () => {
  const result = renderCarouselHtml({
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
  });

  assert.equal(result.slideCount, 2);
  assert.equal(result.theme.name, 'rust');
  assert.ok(result.html.includes('Async Runtime Flow'));
  assert.ok(result.html.includes('<svg'));
  assert.ok(result.html.includes('Work-stealing scheduler keeps all cores busy.'));
});
