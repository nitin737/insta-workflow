import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UI_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(UI_ROOT, '..');

const RENDERER_BASE_CSS = path.join(REPO_ROOT, 'renderer', 'src', 'templates', 'shared', 'base-slide.css');
const UI_BASE_CSS = path.join(UI_ROOT, 'src', 'styles', 'base-slide.css');

test('renderer and carousel-maker-ui share byte-identical base-slide.css', () => {
  assert.ok(fs.existsSync(RENDERER_BASE_CSS), 'Missing renderer base-slide.css');
  assert.ok(fs.existsSync(UI_BASE_CSS), 'Missing carousel-maker-ui base-slide.css');

  const rendererCss = fs.readFileSync(RENDERER_BASE_CSS, 'utf8');
  const uiCss = fs.readFileSync(UI_BASE_CSS, 'utf8');
  assert.equal(uiCss, rendererCss, 'carousel-maker-ui/src/styles/base-slide.css drifted from renderer/src/templates/shared/base-slide.css');
});

test('base-slide.css defines --color-*, --font-*, --type-*, and --radius-* custom properties and covers all 10 archetypes', () => {
  const css = fs.readFileSync(RENDERER_BASE_CSS, 'utf8');

  for (const token of [
    '--color-primary',
    '--color-secondary',
    '--color-tertiary',
    '--color-neon-ai',
    '--color-neutral-bright',
    '--color-neutral-muted',
    '--font-headings',
    '--font-body',
    '--font-mono',
    '--type-hero',
    '--type-h1',
    '--type-h2',
    '--type-body',
    '--type-body-lg',
    '--type-code',
    '--type-label',
    '--type-meta',
    '--radius-sm',
    '--radius-card',
    '--radius-code',
    '--radius-full',
  ]) {
    assert.ok(css.includes(`${token}:`), `Expected custom property ${token} in base-slide.css`);
  }

  for (const selector of [
    '.github-hero-title',     // 1. REPO_HERO
    '.s2-card',               // 2. PAIN_CURE
    '.shiki-window',          // 3. CODE_DIFF
    '.bento-grid',            // 4. DEEP_DIVE_GRID
    '.s5-quickstart-bar',     // 5. QUICKSTART_CTA
    '.diagram-canvas',        // 6. DIAGRAM
    '.step-code-number',      // 7. STEP_CODE
    '.vs-table-shell',        // 8. VS_TABLE
    '.hook-stat-value--stat', // 9. HOOK_STAT
    '.bento-ref-grid',        // 10. BENTO_GRID
  ]) {
    assert.ok(css.includes(selector), `Expected archetype selector ${selector} in base-slide.css`);
  }
});

test('language bar labels avoid writing-mode for html2canvas export compatibility', () => {
  const css = fs.readFileSync(UI_BASE_CSS, 'utf8');
  assert.ok(
    !css.includes('writing-mode'),
    'base-slide.css must not use CSS writing-mode because html2canvas breaks vertical text during image export'
  );
  assert.match(
    css,
    /\.github-language-vertical-bar\s+\.language-bar-labels\s*\{[^}]*rotate\(-90deg\)/,
    'Expected .github-language-vertical-bar .language-bar-labels to use CSS rotate(-90deg)'
  );
});

test('code blocks preserve tab indentation with a 4-column tab width', () => {
  const css = fs.readFileSync(UI_BASE_CSS, 'utf8');
  assert.match(css, /\.shiki-code-body,\s*\.shiki-container pre\.shiki\s*\{[^}]*tab-size:\s*4;/);
  assert.match(css, /\.shiki-line\s*\{[^}]*tab-size:\s*4;/);
});

test('legacy duplicated renderer slide stylesheets remain removed and Studio imports base-slide.css', () => {
  for (const rel of [
    'renderer/src/templates/slide1/styles.css',
    'renderer/src/templates/slide2/styles.css',
    'renderer/src/templates/slide3/styles.css',
    'renderer/src/templates/slide4/styles.css',
    'renderer/src/templates/slide5/styles.css',
    'renderer/src/templates/shared/obsidian-bento.css',
  ]) {
    assert.ok(!fs.existsSync(path.join(REPO_ROOT, rel)), `Legacy stylesheet should not exist: ${rel}`);
  }

  const mainTsx = fs.readFileSync(path.join(UI_ROOT, 'src', 'main.tsx'), 'utf8');
  assert.ok(mainTsx.includes("import './styles/base-slide.css';"), 'Expected main.tsx to import ./styles/base-slide.css');
});
