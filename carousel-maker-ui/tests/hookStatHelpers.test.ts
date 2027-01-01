import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseWafflePercent, resolveHookStatView } from '../src/utils/hookStatHelpers.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UI_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(UI_ROOT, '..');

test('renderer and carousel-maker-ui share byte-identical hookStatHelpers.ts', () => {
  const rendererFile = path.join(REPO_ROOT, 'renderer', 'src', 'templates', 'hook-stat', 'hookStatHelpers.ts');
  const uiFile = path.join(UI_ROOT, 'src', 'utils', 'hookStatHelpers.ts');
  assert.equal(fs.readFileSync(uiFile, 'utf8'), fs.readFileSync(rendererFile, 'utf8'));
});

test('parseWafflePercent handles 0–100% cleanly and rejects out-of-range or non-percent tokens', () => {
  assert.deepEqual(parseWafflePercent('90%'), { percent: 90, litBlocks: 9 });
  assert.deepEqual(parseWafflePercent('0%'), { percent: 0, litBlocks: 0 });
  assert.deepEqual(parseWafflePercent('100%'), { percent: 100, litBlocks: 10 });
  assert.deepEqual(parseWafflePercent('42.7%'), { percent: 42.7, litBlocks: 4 });
  assert.equal(parseWafflePercent('140%'), null);
  assert.equal(parseWafflePercent('-5%'), null);
  assert.equal(parseWafflePercent('10×'), null);
});

test('resolveHookStatView auto-splits legacy 89-char stat sentence into watermark + waffle + statement + supportingLine', () => {
  const view = resolveHookStatView(
    'stat',
    '90% of goroutine leaks in microservices stem from missing context cancellation boundaries.',
    'Mastering context.WithTimeout & propagation',
  );
  assert.equal(view.variant, 'stat');
  assert.equal(view.metricToken, '90%');
  assert.equal(view.watermark, '90');
  assert.equal(view.wafflePercent, 90);
  assert.equal(view.waffleLitBlocks, 9);
  assert.equal(
    view.statement,
    'of goroutine leaks in microservices stem from missing context cancellation boundaries.',
  );
  assert.equal(view.supportingLine, 'Mastering context.WithTimeout & propagation');
  assert.equal(view.valueTier, 'short');
});

test('resolveHookStatView omits waffle for non-percentage stats and uses quote watermark for quote variant', () => {
  const mult = resolveHookStatView('stat', '10×', 'Faster binary serialization.');
  assert.equal(mult.metricToken, '10×');
  assert.equal(mult.watermark, '10×');
  assert.equal(mult.wafflePercent, null);
  assert.equal(mult.supportingLine, null);

  const prose = resolveHookStatView(
    'stat',
    'Every spawned goroutine needs a clear cancellation boundary before shipping to prod.',
    'Context hygiene',
  );
  assert.equal(prose.metricToken, null);
  assert.equal(prose.watermark, null);
  assert.equal(prose.wafflePercent, null);
  assert.equal(prose.valueTier, 'long');

  const quote = resolveHookStatView('quote', 'Make the zero value useful.', 'Go API design');
  assert.equal(quote.variant, 'quote');
  assert.equal(quote.watermark, '“');
  assert.equal(quote.wafflePercent, null);
});
