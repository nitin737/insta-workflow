import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createInMemoryBrandKitRepository,
  type BrandKit,
} from '../src/utils/brandKitStore.ts';
import {
  createInMemoryDraftRepository,
  type CarouselDraft,
} from '../src/utils/draftStore.ts';
import {
  createSyncedBrandKitRepository,
  createSyncedDraftRepository,
  deleteRemoteBrandKit,
  deleteRemoteDraft,
  fetchRemoteDrafts,
  syncEntitiesLastWriteWins,
} from '../src/utils/workspaceSync.ts';

const makeDraft = (id: string, name: string, updatedAt: string): CarouselDraft => ({
  version: 1,
  id,
  name,
  source: 'classic',
  topic: name,
  aspectRatio: '1:1',
  handle: '@golang_verse',
  headerTheme: 'classic',
  brandKitId: null,
  data: {
    topic: name,
  } as CarouselDraft['data'],
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt,
});

const makeKit = (id: string, name: string, updatedAt: string): BrandKit => ({
  version: 1,
  id,
  name,
  handle: '@golang_verse',
  initials: 'GA',
  accent: '#00ADD8',
  secondaryAccent: '#8B5CF6',
  bgHex: '#0B0F19',
  surfaceHex: '#1E293B',
  bgStyle: 'radial',
  fontPair: 'space-jetbrains',
  ctaFooter: 'Follow @golang_verse',
  isDefault: false,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt,
});

describe('workspaceSync last-write-wins merge', () => {
  it('pulls newer remote items, pulls remote-only items, pushes newer/local-only items', async () => {
    const localMap = new Map<string, CarouselDraft>([
      ['shared-local-newer', makeDraft('shared-local-newer', 'Local Newer', '2026-12-20T12:00:00Z')],
      ['shared-remote-newer', makeDraft('shared-remote-newer', 'Local Older', '2026-12-10T10:00:00Z')],
      ['local-only', makeDraft('local-only', 'Only Local', '2026-12-15T10:00:00Z')],
    ]);

    const remoteMap = new Map<string, CarouselDraft>([
      ['shared-local-newer', makeDraft('shared-local-newer', 'Remote Older', '2026-12-19T12:00:00Z')],
      ['shared-remote-newer', makeDraft('shared-remote-newer', 'Remote Newer', '2026-12-21T10:00:00Z')],
      ['remote-only', makeDraft('remote-only', 'Only Remote', '2026-12-18T10:00:00Z')],
    ]);

    const result = await syncEntitiesLastWriteWins<CarouselDraft>({
      listLocal: async () => Array.from(localMap.values()),
      putLocal: async (item) => {
        localMap.set(item.id, item);
      },
      listRemote: async () => Array.from(remoteMap.values()),
      putRemote: async (item) => {
        remoteMap.set(item.id, item);
        return item;
      },
    });

    assert.equal(result.status, 'synced');
    assert.equal(result.pulled, 2);
    assert.equal(result.pushed, 2);
    assert.equal(localMap.get('shared-remote-newer')?.name, 'Remote Newer');
    assert.equal(localMap.get('remote-only')?.name, 'Only Remote');
    assert.equal(remoteMap.get('shared-local-newer')?.name, 'Local Newer');
    assert.equal(remoteMap.get('local-only')?.name, 'Only Local');
  });

  it('returns offline status and preserves local records untouched when backend is unreachable (INV-5)', async () => {
    const localItems = [makeDraft('keep-me', 'Keep Local', '2026-12-20T10:00:00Z')];
    let localWrites = 0;

    const result = await syncEntitiesLastWriteWins<CarouselDraft>({
      listLocal: async () => localItems,
      putLocal: async () => {
        localWrites += 1;
      },
      listRemote: async () => {
        throw new Error('Failed to fetch');
      },
      putRemote: async (item) => item,
    });

    assert.equal(result.status, 'offline');
    assert.equal(result.pulled, 0);
    assert.equal(result.pushed, 0);
    assert.equal(localWrites, 0);
    assert.equal(localItems[0].name, 'Keep Local');
  });
});

describe('workspaceSync HTTP helpers & synced repositories', () => {
  it('validates array responses and treats DELETE 404 as idempotent success', async () => {
    await assert.rejects(
      () =>
        fetchRemoteDrafts({
          baseUrl: 'http://localhost:8081',
          fetchImpl: async () =>
            new Response(JSON.stringify({ not: 'an array' }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            }),
        }),
      /Expected drafts array/,
    );

    await deleteRemoteDraft('missing-id', {
      baseUrl: 'http://localhost:8081',
      fetchImpl: async () => new Response(null, { status: 404 }),
    });

    await deleteRemoteBrandKit('missing-kit', {
      baseUrl: 'http://localhost:8081',
      fetchImpl: async () => new Response(null, { status: 404 }),
    });
  });

  it('keeps local draft and brand kit writes succeeding when background remote write fails', async () => {
    const failingFetch: typeof fetch = async () => {
      throw new Error('ECONNREFUSED');
    };

    const localDrafts = createInMemoryDraftRepository();
    const { repository: syncedDrafts } = createSyncedDraftRepository(
      localDrafts,
      async () => {},
      { baseUrl: 'http://localhost:8081', fetchImpl: failingFetch },
    );

    const createdDraft = await syncedDrafts.create({
      name: 'Offline Draft',
      source: 'classic',
      data: { topic: 'Offline Draft' } as CarouselDraft['data'],
    });
    assert.equal((await syncedDrafts.get(createdDraft.id))?.name, 'Offline Draft');

    const localKits = createInMemoryBrandKitRepository();
    const { repository: syncedKits } = createSyncedBrandKitRepository(
      localKits,
      async () => {},
      { baseUrl: 'http://localhost:8081', fetchImpl: failingFetch },
    );

    const createdKit = await syncedKits.create({
      name: 'Offline Kit',
      handle: '@offline',
    });
    assert.equal((await syncedKits.get(createdKit.id))?.name, 'Offline Kit');

    // Sanity check brand kit LWW helper with mock kit objects
    const remoteKits = new Map<string, BrandKit>();
    const syncRes = await syncEntitiesLastWriteWins<BrandKit>({
      listLocal: async () => [makeKit('kit-1', 'Local Kit', '2026-12-22T10:00:00Z')],
      putLocal: async () => {},
      listRemote: async () => [],
      putRemote: async (item) => {
        remoteKits.set(item.id, item);
        return item;
      },
    });
    assert.equal(syncRes.pushed, 1);
    assert.equal(remoteKits.get('kit-1')?.name, 'Local Kit');
  });
});
