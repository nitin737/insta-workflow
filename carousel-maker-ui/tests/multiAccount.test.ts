import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_BRAND_KIT,
  applyBrandKitUpdate,
  buildNewBrandKitRecord,
  createInMemoryBrandKitRepository,
  validateBrandKitRecord,
  type BrandKit,
} from '../src/utils/brandKitStore.ts';
import {
  InstaApiError,
  createInstagramAccount,
  deleteInstagramAccount,
  fetchAnalyticsSummary,
  fetchCarouselJobs,
  fetchInstagramAccounts,
  submitCarouselJob,
  updateInstagramAccount,
  uploadCarouselSlides,
  validateCarouselJob,
} from '../src/services/instaApi.ts';
import {
  buildPatchMetadataPayload,
  buildRotateTokenPayload,
  classifyJobAccountLabel,
  computeWorstAccountStatus,
  containsForbiddenCredentialKeys,
  getHealthBadgeLabel,
  matchesLegacyGlobalFilter,
  resolvePublishRoute,
  splitAlertAccounts,
  toIsoDatetimeInput,
  type InstagramAccount,
} from '../src/utils/instagramAccountHelpers.ts';
import { syncEntitiesLastWriteWins } from '../src/utils/workspaceSync.ts';

const ACC_A_ID = '11111111-1111-1111-1111-111111111111';
const ACC_B_ID = '22222222-2222-2222-2222-222222222222';
const ACC_EXP_ID = '33333333-3333-3333-3333-333333333333';
const ACC_DISC_ID = '44444444-4444-4444-4444-444444444444';

const makeAccount = (overrides: Partial<InstagramAccount> = {}): InstagramAccount => ({
  id: ACC_A_ID,
  tenantId: 1,
  igUserId: '178414001',
  handle: '@go.bites',
  displayName: 'Go Bites',
  status: 'ACTIVE',
  tokenExpiresAt: '2027-02-01T00:00:00.000Z',
  tokenUpdatedAt: '2026-12-20T00:00:00.000Z',
  tokenConfigured: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-20T00:00:00.000Z',
  ...overrides,
});

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

describe('E02-REQ-11: Instagram account helpers & API client', () => {
  it('computes derived health badges, countdowns, and worst-case nav dot status', () => {
    const now = Date.parse('2026-12-27T00:00:00.000Z');
    const active = makeAccount({ status: 'ACTIVE' });
    const expiring5d = makeAccount({
      id: ACC_B_ID,
      status: 'EXPIRING_SOON',
      tokenExpiresAt: '2027-01-01T00:00:00.000Z',
    });
    const expiringSoonHours = makeAccount({
      id: ACC_B_ID,
      status: 'EXPIRING_SOON',
      tokenExpiresAt: '2026-12-27T12:00:00.000Z',
    });
    const expired = makeAccount({
      id: ACC_EXP_ID,
      status: 'EXPIRED',
      tokenExpiresAt: '2026-12-26T23:00:00.000Z',
    });
    const disconnected = makeAccount({
      id: ACC_DISC_ID,
      status: 'DISCONNECTED',
      tokenConfigured: false,
      tokenExpiresAt: null,
    });

    assert.equal(getHealthBadgeLabel(active, now), 'ACTIVE');
    assert.equal(getHealthBadgeLabel(expiring5d, now), 'EXPIRING SOON · 5d');
    assert.equal(getHealthBadgeLabel(expiringSoonHours, now), 'EXPIRING SOON · < 24h');
    assert.equal(getHealthBadgeLabel(expired, now), 'EXPIRED');
    assert.equal(getHealthBadgeLabel(disconnected, now), 'DISCONNECTED');

    assert.equal(computeWorstAccountStatus([]), null);
    assert.equal(computeWorstAccountStatus([disconnected]), 'DISCONNECTED');
    assert.equal(computeWorstAccountStatus([active, disconnected]), 'ACTIVE');
    assert.equal(computeWorstAccountStatus([active, expiring5d]), 'EXPIRING_SOON');
    assert.equal(computeWorstAccountStatus([active, expiring5d, expired]), 'EXPIRED');

    const alerts = splitAlertAccounts([active, expiring5d, expired, disconnected]);
    assert.deepEqual(
      alerts.expired.map((a) => a.id),
      [ACC_EXP_ID],
    );
    assert.deepEqual(
      alerts.expiringSoon.map((a) => a.id),
      [ACC_B_ID],
    );
  });

  it('builds minimal PATCH metadata payloads (omitted vs explicit null) and forbids disconnect+token', async () => {
    const orig = makeAccount({
      handle: '@go.bites',
      displayName: 'Go Bites',
      tokenExpiresAt: '2027-02-01T00:00:00.000Z',
    });

    // Unchanged fields are omitted (tokenExpiresAt rendered in browser-local time)
    assert.deepEqual(
      buildPatchMetadataPayload(orig, {
        handle: '@go.bites',
        displayName: 'Go Bites',
        tokenExpiresAt: toIsoDatetimeInput(orig.tokenExpiresAt),
      }),
      {},
    );

    // Sub-minute seconds/ms must NOT trigger spurious tokenExpiresAt PATCH when untouched
    const withSeconds = makeAccount({
      handle: '@go.bites',
      displayName: 'Go Bites',
      tokenExpiresAt: '2027-02-01T12:30:45.123Z',
    });
    assert.deepEqual(
      buildPatchMetadataPayload(withSeconds, {
        handle: '@go.bites.v2',
        displayName: 'Go Bites',
        tokenExpiresAt: toIsoDatetimeInput(withSeconds.tokenExpiresAt),
      }),
      { handle: '@go.bites.v2' },
    );

    // Clearing displayName or tokenExpiresAt sends explicit null
    assert.deepEqual(
      buildPatchMetadataPayload(orig, {
        handle: '@go.bites',
        displayName: '   ',
        tokenExpiresAt: '',
      }),
      { displayName: null, tokenExpiresAt: null },
    );

    // Rotate payload sets only accessToken when expiry unchanged
    assert.deepEqual(
      buildRotateTokenPayload(orig, 'EAAG-NEW-TOKEN', toIsoDatetimeInput(orig.tokenExpiresAt)),
      { accessToken: 'EAAG-NEW-TOKEN' },
    );

    // API rejects combining disconnected: true and accessToken client-side
    await assert.rejects(
      () =>
        updateInstagramAccount(ACC_A_ID, {
          disconnected: true,
          accessToken: 'EAAG-NO',
        }),
      (err: unknown) => err instanceof InstaApiError && err.code === 'VALIDATION',
    );
  });

  it('covers GET/POST/PATCH/DELETE including 409, 503, and 204 responses without storing tokens', async () => {
    const calls: Array<{ url: string; method: string; body?: string }> = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const body = typeof init?.body === 'string' ? init.body : undefined;
      calls.push({ url, method, body });

      if (method === 'GET') {
        return jsonResponse([
          makeAccount({ tokenConfigured: true }),
          // Server response accidentally includes extra field — validator strips it!
          { ...makeAccount({ id: ACC_B_ID, handle: '@ai.lab' }), tokenHint: 'abcd' },
        ]);
      }
      if (method === 'POST' && body?.includes('dup-id')) {
        return jsonResponse({ error: 'Duplicate account' }, 409);
      }
      if (method === 'POST' && body?.includes('key-missing')) {
        return jsonResponse({ error: 'INSTAGRAM_TOKEN_ENCRYPTION_KEY is not configured' }, 503);
      }
      if (method === 'POST') {
        return jsonResponse(makeAccount({ id: ACC_B_ID, handle: '@neural.systems' }), 201);
      }
      if (method === 'DELETE' && url.endsWith(ACC_A_ID)) {
        return jsonResponse({ error: 'Referenced by BrandKit' }, 409);
      }
      if (method === 'DELETE') {
        return new Response(null, { status: 204 });
      }
      return jsonResponse(makeAccount({ status: 'DISCONNECTED', tokenConfigured: false }));
    };

    const list = await fetchInstagramAccounts({ baseUrl: 'http://test.local', fetchImpl });
    assert.equal(list.length, 2);
    assert.equal(containsForbiddenCredentialKeys(list), false);

    await assert.rejects(
      () =>
        createInstagramAccount(
          { igUserId: 'dup-id', handle: '@dup', accessToken: 'tok' },
          { baseUrl: 'http://test.local', fetchImpl },
        ),
      (err: unknown) => err instanceof InstaApiError && err.status === 409,
    );

    await assert.rejects(
      () =>
        createInstagramAccount(
          { igUserId: 'key-missing', handle: '@nokey', accessToken: 'tok' },
          { baseUrl: 'http://test.local', fetchImpl },
        ),
      (err: unknown) => err instanceof InstaApiError && err.status === 503,
    );

    const created = await createInstagramAccount(
      { igUserId: '999', handle: '@neural.systems', accessToken: 'SECRET-TOKEN-1' },
      { baseUrl: 'http://test.local', fetchImpl },
    );
    assert.equal(created.id, ACC_B_ID);
    assert.equal(containsForbiddenCredentialKeys(created), false);

    await assert.rejects(
      () => deleteInstagramAccount(ACC_A_ID, { baseUrl: 'http://test.local', fetchImpl }),
      (err: unknown) => err instanceof InstaApiError && err.status === 409,
    );

    await deleteInstagramAccount(ACC_B_ID, { baseUrl: 'http://test.local', fetchImpl });
  });
});

describe('E02-REQ-12 & INV-3: Brand Kit linking, publish routing, and zero credential persistence', () => {
  it('persists only instagramAccountId UUID on BrandKit and syncs offline-safe with zero secrets', async () => {
    const repo = createInMemoryBrandKitRepository();
    const kitA = await repo.create({
      name: 'Go Bits Kit',
      handle: '@go.bites',
      instagramAccountId: ACC_A_ID,
    });
    assert.equal(kitA.instagramAccountId, ACC_A_ID);
    assert.equal(containsForbiddenCredentialKeys(kitA), false);

    // Omitted instagramAccountId preserves existing binding
    const renamed = await repo.update(kitA.id, { name: 'Go Bits v2' });
    assert.equal(renamed.instagramAccountId, ACC_A_ID);

    // Explicit null clears binding
    const unlinked = await repo.update(kitA.id, { instagramAccountId: null });
    assert.equal(unlinked.instagramAccountId, null);

    // Syncs cleanly when remote returns instagramAccountId
    const pushedPayloads: BrandKit[] = [];
    const remoteKit: BrandKit = buildNewBrandKitRecord({
      name: 'Remote Kit',
      handle: '@neural.systems',
      instagramAccountId: ACC_B_ID,
    });
    const syncRes = await syncEntitiesLastWriteWins<BrandKit>({
      listLocal: () => repo.list(),
      putLocal: async (item) => {
        await repo.create({
          name: item.name,
          handle: item.handle,
          instagramAccountId: item.instagramAccountId,
        });
      },
      listRemote: async () => [remoteKit],
      putRemote: async (item) => {
        pushedPayloads.push(item);
        return item;
      },
    });
    assert.equal(syncRes.status, 'synced');
    assert.equal(containsForbiddenCredentialKeys(pushedPayloads), false);

    // Corrupt non-string instagramAccountId is rejected
    assert.throws(() =>
      validateBrandKitRecord({
        ...applyBrandKitUpdate(DEFAULT_BRAND_KIT, {}),
        instagramAccountId: 12345,
      }),
    );
  });

  it('routes two Brand Kits to distinct accounts, omits brandKitId for built-in, and warns on unlinked/expired', async () => {
    const accA = makeAccount({ id: ACC_A_ID, handle: '@go.bites', status: 'ACTIVE' });
    const accB = makeAccount({ id: ACC_B_ID, handle: '@neural.systems', status: 'ACTIVE' });
    const accExp = makeAccount({ id: ACC_EXP_ID, handle: '@expired.ops', status: 'EXPIRED' });
    const accounts = [accA, accB, accExp];

    const kitA: BrandKit = { ...DEFAULT_BRAND_KIT, id: 'kit-a', name: 'Kit A', instagramAccountId: ACC_A_ID };
    const kitB: BrandKit = { ...DEFAULT_BRAND_KIT, id: 'kit-b', name: 'Kit B', instagramAccountId: ACC_B_ID };
    const kitUnlinked: BrandKit = { ...DEFAULT_BRAND_KIT, id: 'kit-u', name: 'Kit U', instagramAccountId: null };
    const kitExpired: BrandKit = { ...DEFAULT_BRAND_KIT, id: 'kit-e', name: 'Kit E', instagramAccountId: ACC_EXP_ID };

    // Kit A ignores conflicting explicitAccountId (locked to Kit A's account)
    const routeA = resolvePublishRoute({ brandKit: kitA, explicitAccountId: ACC_B_ID, accounts });
    assert.equal(routeA.brandKitIdToSend, 'kit-a');
    assert.equal(routeA.instagramAccountIdToSend, ACC_A_ID);
    assert.equal(routeA.isLockedByBrandKit, true);
    assert.equal(routeA.mediaFormat, 'CAROUSEL');
    assert.equal(routeA.warning, null);

    const routeB = resolvePublishRoute({ brandKit: kitB, accounts });
    assert.equal(routeB.brandKitIdToSend, 'kit-b');
    assert.equal(routeB.instagramAccountIdToSend, ACC_B_ID);
    assert.notEqual(routeA.instagramAccountIdToSend, routeB.instagramAccountIdToSend);

    // Built-in kit omits brandKitId and shows Legacy global env account
    const routeBuiltIn = resolvePublishRoute({ brandKit: DEFAULT_BRAND_KIT, accounts });
    assert.equal(routeBuiltIn.brandKitIdToSend, undefined);
    assert.equal(routeBuiltIn.instagramAccountIdToSend, undefined);
    assert.equal(routeBuiltIn.warning, null);

    // Unlinked custom kit warns instead of falling back silently
    const routeUnlinked = resolvePublishRoute({ brandKit: kitUnlinked, accounts });
    assert.equal(routeUnlinked.isUnlinkedCustomKit, true);
    assert.match(routeUnlinked.warning ?? '', /PUBLISH_FAILED/);

    // Expired linked account warns
    const routeExpired = resolvePublishRoute({ brandKit: kitExpired, accounts });
    assert.match(routeExpired.warning ?? '', /expired/i);

    // Verify submitCarouselJob and uploadCarouselSlides send brandKitId/instagramAccountId/mediaFormat
    let submittedBody: Record<string, unknown> | null = null;
    let uploadedForm: FormData | null = null;
    const jobResp = {
      jobId: 'job-1',
      status: 'PENDING',
      imageUrls: [],
      pdfUrl: null,
      tenantId: 1,
      brandKitId: 'kit-a',
      instagramAccountId: ACC_A_ID,
      mediaFormat: 'CAROUSEL',
      topic: 'Go Channels',
      caption: null,
      hashtags: null,
      carouselJson: null,
      qaScore: null,
      qaNotes: null,
      scheduledAt: null,
      errorMessage: null,
      instagramContainerId: null,
      instagramMediaId: null,
      dryRun: true,
    };

    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith('/api/v1/carousels')) {
        submittedBody = JSON.parse(String(init?.body ?? '{}'));
        return jsonResponse(jobResp, 202);
      }
      if (url.endsWith('/api/v1/carousels/upload')) {
        uploadedForm = init?.body as FormData;
        return jsonResponse({ ...jobResp, status: 'COMPLETED' }, 201);
      }
      return jsonResponse({}, 404);
    };

    await submitCarouselJob(
      {
        topic: 'Go Channels',
        pillar: 'Go Bites',
        tone: 'educational',
        brandKitId: routeA.brandKitIdToSend,
        instagramAccountId: routeA.instagramAccountIdToSend,
        mediaFormat: 'CAROUSEL',
      },
      { baseUrl: 'http://test.local', fetchImpl },
    );
    assert.equal(submittedBody?.brandKitId, 'kit-a');
    assert.equal(submittedBody?.instagramAccountId, ACC_A_ID);
    assert.equal(submittedBody?.mediaFormat, 'CAROUSEL');

    const pngBlob = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
    await uploadCarouselSlides(
      {
        files: [{ blob: pngBlob, fileName: 'slide_1.png' }],
        topic: 'Neural nets',
        brandKitId: routeB.brandKitIdToSend,
        instagramAccountId: routeB.instagramAccountIdToSend,
        mediaFormat: 'CAROUSEL',
      },
      { baseUrl: 'http://test.local', fetchImpl },
    );
    assert.equal(uploadedForm?.get('brandKitId'), 'kit-b');
    assert.equal(uploadedForm?.get('instagramAccountId'), ACC_B_ID);
    assert.equal(uploadedForm?.get('mediaFormat'), 'CAROUSEL');
  });
});

describe('E02-REQ-13 & E02-REQ-14: Scoped /queue and /insights filters & job labels', () => {
  it('passes instagramAccountId query param to /carousels and /analytics/summary', async () => {
    const requestedUrls: string[] = [];
    const fetchImpl: typeof fetch = async (input) => {
      const url = String(input);
      requestedUrls.push(url);
      if (url.includes('/analytics/summary')) {
        return jsonResponse({
          totalSamples: 2,
          avgEngagementByPillar: { 'Go Bites': 12.5 },
          avgEngagementByTone: { educational: 12.5 },
          recommendedPillar: 'Go Bites',
        });
      }
      return jsonResponse([]);
    };

    await fetchCarouselJobs({
      baseUrl: 'http://test.local',
      from: '2026-12-01',
      to: '2027-01-01',
      tz: 'UTC',
      instagramAccountId: ACC_A_ID,
      fetchImpl,
    });
    await fetchAnalyticsSummary({
      baseUrl: 'http://test.local',
      instagramAccountId: ACC_B_ID,
      fetchImpl,
    });

    assert.equal(
      requestedUrls[0],
      `http://test.local/api/v1/carousels?from=2026-12-01&to=2027-01-01&tz=UTC&instagramAccountId=${ACC_A_ID}`,
    );
    assert.equal(
      requestedUrls[1],
      `http://test.local/api/v1/analytics/summary?instagramAccountId=${ACC_B_ID}`,
    );
  });

  it('classifies linked, unlinked-kit, and legacy global jobs accurately', () => {
    const accA = makeAccount({ id: ACC_A_ID, handle: '@go.bites', status: 'ACTIVE' });
    const byId = new Map<string, InstagramAccount>([[ACC_A_ID, accA]]);

    const linkedJob = validateCarouselJob({
      jobId: 'j-linked',
      status: 'APPROVED',
      imageUrls: [],
      brandKitId: 'kit-a',
      instagramAccountId: ACC_A_ID,
      mediaFormat: 'CAROUSEL',
      topic: 'Linked',
      dryRun: true,
    });
    const unlinkedKitJob = validateCarouselJob({
      jobId: 'j-unlinked',
      status: 'PUBLISH_FAILED',
      imageUrls: [],
      brandKitId: 'kit-u',
      instagramAccountId: null,
      mediaFormat: null,
      topic: 'Unlinked',
      errorMessage: 'access_token=[REDACTED]',
      dryRun: true,
    });
    const legacyJob = validateCarouselJob({
      jobId: 'j-legacy',
      status: 'PUBLISHED',
      imageUrls: [],
      topic: 'Legacy',
      dryRun: false,
    });

    assert.equal(classifyJobAccountLabel(linkedJob, byId).kind, 'linked');
    assert.equal(classifyJobAccountLabel(linkedJob, byId).label, '@go.bites');
    assert.equal(matchesLegacyGlobalFilter(linkedJob), false);

    assert.equal(classifyJobAccountLabel(unlinkedKitJob, byId).kind, 'unlinked-kit');
    assert.equal(classifyJobAccountLabel(unlinkedKitJob, byId).label, 'Unlinked kit');
    assert.equal(unlinkedKitJob.mediaFormat, 'CAROUSEL');
    assert.equal(matchesLegacyGlobalFilter(unlinkedKitJob), false);

    assert.equal(classifyJobAccountLabel(legacyJob, byId).kind, 'legacy');
    assert.equal(classifyJobAccountLabel(legacyJob, byId).label, 'Legacy global');
    assert.equal(matchesLegacyGlobalFilter(legacyJob), true);
  });
});
