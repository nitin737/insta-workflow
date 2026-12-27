import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_REEL_DURATION_SECONDS,
  MAX_REEL_DURATION_SECONDS,
  MEDIA_FORMAT_OPTIONS,
  MIN_REEL_DURATION_SECONDS,
  clampReelDurationSeconds,
  parseMediaFormat,
  resolveMediaFormatAspect,
} from '../src/utils/slideHelpers.ts';
import {
  formatReelDuration,
  formatVideoSize,
  getFormatChipVariant,
  getHttpsVideoUrl,
  isReelJob,
} from '../src/utils/queueHelpers.ts';
import {
  InstaApiError,
  fetchReelAudioTracks,
  repurposeCarouselJob,
  submitCarouselJob,
  validateAudioTrackList,
  validateCarouselJob,
} from '../src/services/instaApi.ts';

const makeReelJobJson = (overrides: Record<string, unknown> = {}) => ({
  jobId: 'reel-1111-2222-3333',
  status: 'COMPLETED',
  imageUrls: [],
  pdfUrl: null,
  tenantId: 1,
  topic: 'Go Channels Reel',
  caption: 'Quick intro',
  hashtags: 'golang,concurrency',
  carouselJson: null,
  qaScore: null,
  qaNotes: null,
  scheduledAt: null,
  errorMessage: null,
  instagramContainerId: null,
  instagramMediaId: null,
  dryRun: true,
  mediaFormat: 'REEL',
  aspectRatio: '9:16',
  sourceJobId: 'source-aaaa-bbbb-cccc',
  videoUrl: 'https://res.cloudinary.com/demo/video/upload/reel.mp4',
  coverUrl: 'https://res.cloudinary.com/demo/image/upload/cover.jpg',
  durationSeconds: 20.0,
  videoSizeBytes: 11_953_766,
  audioTrackId: 'silent',
  reelSpecJson: '{"source":"FRESH","renderDurationMs":3200}',
  ...overrides,
});

describe('E04-REQ-13: REEL format lock, duration bounds, audio catalog & async APIs', () => {
  it('supports REEL format option locked to 9:16 and clamps durations to 3..60s', () => {
    assert.ok(MEDIA_FORMAT_OPTIONS.some((o) => o.value === 'REEL'));
    assert.equal(parseMediaFormat('REEL'), 'REEL');
    assert.equal(resolveMediaFormatAspect('REEL', '1:1'), '9:16');
    assert.equal(resolveMediaFormatAspect('REEL', '4:5'), '9:16');

    assert.equal(MIN_REEL_DURATION_SECONDS, 3);
    assert.equal(MAX_REEL_DURATION_SECONDS, 60);
    assert.equal(DEFAULT_REEL_DURATION_SECONDS, 20);
    assert.equal(clampReelDurationSeconds(1), 3);
    assert.equal(clampReelDurationSeconds(95), 60);
    assert.equal(clampReelDurationSeconds('not-a-number'), 20);
    assert.equal(clampReelDurationSeconds(24.6), 25);
  });

  it('fetches audio tracks on 200 and surfaces 503 cleanly for silent fallback', async () => {
    const tracks = await fetchReelAudioTracks({
      baseUrl: 'http://127.0.0.1:8081',
      fetchImpl: async (url) => {
        assert.equal(String(url), 'http://127.0.0.1:8081/api/v1/reels/audio-tracks');
        return new Response(
          JSON.stringify([
            {
              id: 'lofi-pulse',
              label: 'Lo-Fi Pulse',
              mood: 'calm',
              durationSeconds: 32,
              license: 'CC0',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      },
    });
    assert.equal(tracks.length, 1);
    assert.equal(tracks[0].id, 'lofi-pulse');
    assert.equal(tracks[0].license, 'CC0');

    // Also supports { items: [...] } envelope
    const wrapped = validateAudioTrackList({
      items: [{ id: 'synth-1', label: 'Synth', mood: 'tech', durationSeconds: 20, license: 'CC0' }],
    });
    assert.equal(wrapped[0].id, 'synth-1');

    await assert.rejects(
      () =>
        fetchReelAudioTracks({
          baseUrl: 'http://127.0.0.1:8081',
          fetchImpl: async () =>
            new Response(JSON.stringify({ error: 'video-renderer unavailable' }), {
              status: 503,
              headers: { 'Content-Type': 'application/json' },
            }),
        }),
      (err: unknown) => err instanceof InstaApiError && err.status === 503,
    );
  });

  it('submits fresh REEL jobs with 9:16 lock, duration bounds, audioTrackId, and 202 Accepted', async () => {
    let sentBody: Record<string, unknown> | null = null;
    const queued = await submitCarouselJob(
      {
        topic: 'Go context cancellation',
        pillar: 'Go Bites',
        tone: 'educational',
        mediaFormat: 'REEL',
        aspectRatio: '1:1', // overridden to 9:16
        targetDurationSeconds: 25,
        audioTrackId: 'none',
      },
      {
        baseUrl: 'http://127.0.0.1:8081',
        fetchImpl: async (_url, init) => {
          sentBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
          return new Response(JSON.stringify(makeReelJobJson({ status: 'PENDING' })), {
            status: 202,
            headers: { 'Content-Type': 'application/json' },
          });
        },
      },
    );

    assert.equal(queued.status, 'PENDING');
    assert.equal(queued.mediaFormat, 'REEL');
    assert.deepEqual(sentBody, {
      topic: 'Go context cancellation',
      pillar: 'Go Bites',
      tone: 'educational',
      mediaFormat: 'REEL',
      aspectRatio: '9:16',
      targetDurationSeconds: 25,
      audioTrackId: 'none',
    });

    await assert.rejects(
      () =>
        submitCarouselJob({
          topic: 'Too short',
          pillar: 'Go Bites',
          tone: 'educational',
          mediaFormat: 'REEL',
          targetDurationSeconds: 2,
        }),
      /3 and 60/,
    );
  });

  it('repurposes CAROUSEL to REEL expecting HTTP 202 Accepted and passing outro/audio/duration options', async () => {
    let sentBody: Record<string, unknown> | null = null;
    const queued = await repurposeCarouselJob(
      'source-aaaa-bbbb-cccc',
      {
        targetFormat: 'REEL',
        targetDurationSeconds: 18,
        audioTrackId: 'lofi-pulse',
        includeOutro: false,
      },
      {
        baseUrl: 'http://127.0.0.1:8081',
        fetchImpl: async (_url, init) => {
          sentBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
          return new Response(JSON.stringify(makeReelJobJson({ status: 'PENDING' })), {
            status: 202,
            headers: { 'Content-Type': 'application/json' },
          });
        },
      },
    );

    assert.equal(queued.sourceJobId, 'source-aaaa-bbbb-cccc');
    assert.deepEqual(sentBody, {
      targetFormat: 'REEL',
      aspectRatio: '9:16',
      targetDurationSeconds: 18,
      audioTrackId: 'lofi-pulse',
      includeOutro: false,
    });

    // Rejects unexpected 201 for async REEL repurpose
    await assert.rejects(
      () =>
        repurposeCarouselJob(
          'source-aaaa-bbbb-cccc',
          { targetFormat: 'REEL' },
          {
            baseUrl: 'http://127.0.0.1:8081',
            fetchImpl: async () =>
              new Response(JSON.stringify(makeReelJobJson()), {
                status: 201,
                headers: { 'Content-Type': 'application/json' },
              }),
          },
        ),
      (err: unknown) => err instanceof InstaApiError && err.code === 'INVALID_RESPONSE',
    );
  });
});

describe('E04-REQ-14: REEL metadata validation, safe HTTPS video URLs & formatting', () => {
  it('validates all 6 nullable video fields on CarouselJob and preserves backward compatibility', () => {
    const reel = validateCarouselJob(makeReelJobJson());
    assert.equal(reel.videoUrl, 'https://res.cloudinary.com/demo/video/upload/reel.mp4');
    assert.equal(reel.coverUrl, 'https://res.cloudinary.com/demo/image/upload/cover.jpg');
    assert.equal(reel.durationSeconds, 20.0);
    assert.equal(reel.videoSizeBytes, 11_953_766);
    assert.equal(reel.audioTrackId, 'silent');
    assert.equal(reel.reelSpecJson, '{"source":"FRESH","renderDurationMs":3200}');
    assert.equal(isReelJob(reel), true);
    assert.equal(getFormatChipVariant('REEL'), 'reel');

    assert.equal(formatReelDuration(20), '20.0s');
    assert.equal(formatReelDuration(null), null);
    assert.equal(formatVideoSize(11_953_766), '11.4 MB');
    assert.equal(formatVideoSize(512_000), '500 KB');
    assert.equal(formatVideoSize(0), null);
  });

  it('accepts only public HTTPS video/poster URLs and rejects unsafe schemes', () => {
    assert.equal(
      getHttpsVideoUrl('https://res.cloudinary.com/demo/reel.mp4'),
      'https://res.cloudinary.com/demo/reel.mp4',
    );
    assert.equal(getHttpsVideoUrl('http://res.cloudinary.com/demo/reel.mp4'), null);
    assert.equal(getHttpsVideoUrl('javascript:alert(1)'), null);
    assert.equal(getHttpsVideoUrl('data:video/mp4;base64,AAAA'), null);
    assert.equal(getHttpsVideoUrl('/local/output/reel.mp4'), null);
    assert.equal(getHttpsVideoUrl('not a url'), null);
    assert.equal(getHttpsVideoUrl(null), null);
  });
});
