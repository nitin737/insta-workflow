import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { createSsrPreview, InstaApiError } from '../src/services/instaApi.ts';

describe('createSsrPreview API helper (REQ-09, REQ-10, INV-5)', () => {
  it('posts preview payload to /api/v1/carousels/ssr-previews and returns HTML payload', async () => {
    let calledUrl = '';
    let calledBody = '';

    const result = await createSsrPreview(
      {
        topic: 'Go Channels',
        format: 'single',
        aspectRatio: '4:5',
        slideIndex: 0,
        brandTokens: {
          handle: '@neural.lab',
          bgStyle: 'grid',
          fontPair: 'editorial-mono',
          isCustom: true,
        },
        slides: [{ type: 'PAIN_CURE', headline: 'Fast Channels', pain: 'a', cure: 'b', features: [] }],
      },
      {
        baseUrl: 'http://localhost:8081',
        fetchImpl: async (url, init) => {
          calledUrl = String(url);
          calledBody = String(init?.body ?? '');
          return new Response(
            JSON.stringify({
              html: '<!DOCTYPE html><html><body>OK</body></html>',
              slideCount: 1,
              slideIds: ['slide-1'],
              theme: { name: 'go' },
              format: 'single',
              aspectRatio: '4:5',
              width: 1080,
              height: 1350,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        },
      },
    );

    assert.equal(calledUrl, 'http://localhost:8081/api/v1/carousels/ssr-previews');
    const parsed = JSON.parse(calledBody) as { brandTokens: { bgStyle: string } };
    assert.equal(parsed.brandTokens.bgStyle, 'grid');
    assert.ok(result.html.includes('OK'));
    assert.equal(result.slideCount, 1);
  });

  it('throws validation error on unsupported format or empty slides without calling fetch', async () => {
    let called = false;
    await assert.rejects(
      () =>
        createSsrPreview(
          { format: 'pdf' as 'carousel', slides: [{ type: 'PAIN_CURE', headline: 'x', pain: 'a', cure: 'b', features: [] }] },
          {
            fetchImpl: async () => {
              called = true;
              return new Response('{}', { status: 200 });
            },
          },
        ),
      (err: unknown) => err instanceof InstaApiError && err.code === 'VALIDATION',
    );
    await assert.rejects(
      () =>
        createSsrPreview(
          { format: 'carousel', slides: [] },
          {
            fetchImpl: async () => {
              called = true;
              return new Response('{}', { status: 200 });
            },
          },
        ),
      (err: unknown) => err instanceof InstaApiError && err.code === 'VALIDATION',
    );
    assert.equal(called, false);
  });

  it('surfaces 503 error message from insta-api envelope', async () => {
    await assert.rejects(
      () =>
        createSsrPreview(
          { format: 'carousel', slide1: { bigTitle: 'Cobra' } },
          {
            baseUrl: 'http://localhost:8081',
            fetchImpl: async () =>
              new Response(JSON.stringify({ error: 'SSR renderer is unreachable.' }), {
                status: 503,
                headers: { 'Content-Type': 'application/json' },
              }),
          },
        ),
      (err: unknown) =>
        err instanceof InstaApiError &&
        err.code === 'HTTP' &&
        err.status === 503 &&
        err.message.includes('unreachable'),
    );
  });
});
