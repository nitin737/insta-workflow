import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Group, NativeSelect, Skeleton, Text, TextInput } from '@mantine/core';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  ImageOff,
  RotateCcw,
  Search,
} from 'lucide-react';
import type {
  AnalyticsPlatform,
  AnalyticsPostRow,
  InstagramAccount,
} from '../../services/instaApi';
import type { ThreadsAccount } from '../../services/threadsApi';
import { formatAccountHandle } from '../../utils/instagramAccountHelpers';
import {
  ANALYTICS_MEDIA_FORMAT_OPTIONS,
  filterAndSortAnalyticsPosts,
  formatCapturedTimestamp,
  formatCompactMetric,
  formatEngagementScore,
  formatMediaFormatLabel,
  isSafeExternalHttpUrl,
  type AnalyticsPostSortKey,
} from '../../utils/insightsHelpers';

interface InsightsPostExplorerProps {
  posts: readonly AnalyticsPostRow[];
  accountsById: ReadonlyMap<string, InstagramAccount>;
  threadsAccountsById?: ReadonlyMap<string, ThreadsAccount>;
  platformFilter?: AnalyticsPlatform;
  isLoading: boolean;
  isError: boolean;
  errorMessage?: string;
  onRetry: () => void;
}

interface SortHeaderDef {
  key: AnalyticsPostSortKey;
  label: string;
}

const SORT_HEADERS: ReadonlyArray<SortHeaderDef> = [
  { key: 'views', label: 'Views' },
  { key: 'reach', label: 'Reach' },
  { key: 'likes', label: 'Likes' },
  { key: 'comments', label: 'Comments' },
  { key: 'saved', label: 'Saves' },
  { key: 'shares', label: 'Shares' },
  { key: 'engagementScore', label: 'Score' },
  { key: 'capturedAt', label: 'Captured' },
];

export default function InsightsPostExplorer({
  posts,
  accountsById,
  threadsAccountsById,
  platformFilter = 'INSTAGRAM',
  isLoading,
  isError,
  errorMessage,
  onRetry,
}: InsightsPostExplorerProps) {
  const [search, setSearch] = useState('');
  const [pillarFilter, setPillarFilter] = useState('ALL');
  const [toneFilter, setToneFilter] = useState('ALL');
  const [formatFilter, setFormatFilter] = useState('ALL');
  const [sortKey, setSortKey] = useState<AnalyticsPostSortKey>('capturedAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [brokenThumbUrls, setBrokenThumbUrls] = useState<Set<string>>(() => new Set());

  const pillarOptions = useMemo(() => {
    const unique = new Set<string>();
    for (const post of posts) {
      if (post.pillar && post.pillar.trim()) unique.add(post.pillar);
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [posts]);

  const toneOptions = useMemo(() => {
    const unique = new Set<string>();
    for (const post of posts) {
      if (post.tone && post.tone.trim()) unique.add(post.tone);
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [posts]);

  const effectivePillarFilter =
    pillarFilter !== 'ALL' && pillarOptions.includes(pillarFilter) ? pillarFilter : 'ALL';
  const effectiveToneFilter =
    toneFilter !== 'ALL' && toneOptions.includes(toneFilter) ? toneFilter : 'ALL';

  const formatOptions = useMemo(
    () =>
      platformFilter === 'INSTAGRAM'
        ? ANALYTICS_MEDIA_FORMAT_OPTIONS.filter((opt) => opt.value !== 'THREADS_TEXT')
        : ANALYTICS_MEDIA_FORMAT_OPTIONS,
    [platformFilter],
  );
  const effectiveFormatFilter =
    formatFilter !== 'ALL' && formatOptions.some((opt) => opt.value === formatFilter)
      ? formatFilter
      : 'ALL';

  const visiblePosts = useMemo(
    () =>
      filterAndSortAnalyticsPosts(posts, {
        search,
        pillar: effectivePillarFilter,
        tone: effectiveToneFilter,
        mediaFormat: effectiveFormatFilter,
        sortKey,
        sortDir,
      }),
    [posts, search, effectivePillarFilter, effectiveToneFilter, effectiveFormatFilter, sortKey, sortDir],
  );

  const hasActiveFilters =
    search.trim().length > 0 ||
    effectivePillarFilter !== 'ALL' ||
    effectiveToneFilter !== 'ALL' ||
    effectiveFormatFilter !== 'ALL';

  const handleSort = (nextKey: AnalyticsPostSortKey) => {
    if (nextKey === sortKey) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(nextKey);
      setSortDir('desc');
    }
  };

  const clearFilters = () => {
    setSearch('');
    setPillarFilter('ALL');
    setToneFilter('ALL');
    setFormatFilter('ALL');
  };

  const renderSortIcon = (key: AnalyticsPostSortKey) => {
    if (key !== sortKey) {
      return <ArrowUpDown size={12} aria-hidden="true" className="insights-sort-icon" />;
    }
    return sortDir === 'desc' ? (
      <ArrowDown size={12} aria-hidden="true" className="insights-sort-icon is-active" />
    ) : (
      <ArrowUp size={12} aria-hidden="true" className="insights-sort-icon is-active" />
    );
  };

  return (
    <section
      className="insights-section"
      aria-label="Post performance explorer"
      data-testid="insights-post-explorer"
    >
      <div className="insights-section-header">
        <div>
          <div className="insights-section-eyebrow">Per-Post Attribution</div>
          <h2 className="insights-section-heading">Post Performance</h2>
        </div>
        <span className="insights-badge insights-badge-neutral">
          {visiblePosts.length} of {posts.length} post{posts.length === 1 ? '' : 's'}
        </span>
      </div>

      <article className="insights-panel-card">
        <div className="insights-posts-toolbar">
          <div className="insights-field insights-posts-search">
            <label htmlFor="insights-posts-search-input">Search</label>
            <TextInput
              id="insights-posts-search-input"
              size="xs"
              placeholder="Search topic or media ID…"
              value={search}
              onChange={(e) => setSearch(e.currentTarget.value)}
              leftSection={<Search size={13} aria-hidden="true" />}
              data-testid="insights-posts-search"
            />
          </div>

          <div className="insights-field">
            <label htmlFor="insights-posts-pillar-select">Pillar</label>
            <NativeSelect
              id="insights-posts-pillar-select"
              size="xs"
              value={effectivePillarFilter}
              onChange={(e) => setPillarFilter(e.currentTarget.value)}
              data-testid="insights-posts-filter-pillar"
            >
              <option value="ALL">All pillars</option>
              {pillarOptions.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </NativeSelect>
          </div>

          <div className="insights-field">
            <label htmlFor="insights-posts-tone-select">Tone</label>
            <NativeSelect
              id="insights-posts-tone-select"
              size="xs"
              value={effectiveToneFilter}
              onChange={(e) => setToneFilter(e.currentTarget.value)}
              data-testid="insights-posts-filter-tone"
            >
              <option value="ALL">All tones</option>
              {toneOptions.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </NativeSelect>
          </div>

          <div className="insights-field">
            <label htmlFor="insights-posts-format-select">Format</label>
            <NativeSelect
              id="insights-posts-format-select"
              size="xs"
              value={effectiveFormatFilter}
              onChange={(e) => setFormatFilter(e.currentTarget.value)}
              data-testid="insights-posts-filter-format"
            >
              {formatOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </NativeSelect>
          </div>

          {hasActiveFilters && (
            <Button
              size="xs"
              variant="default"
              onClick={clearFilters}
              data-testid="insights-posts-clear-filters"
            >
              Clear
            </Button>
          )}
        </div>

        {isError && (
          <Alert
            color="red"
            variant="light"
            icon={<AlertTriangle size={16} aria-hidden="true" />}
            title="Could not load post performance"
            role="alert"
            data-testid="insights-posts-error"
          >
            <Group justify="space-between" align="flex-start" wrap="wrap" gap="sm">
              <Text size="sm">
                {errorMessage || 'Unable to fetch GET /api/v1/analytics/posts.'}
              </Text>
              <Button
                size="xs"
                variant="default"
                onClick={onRetry}
                leftSection={<RotateCcw size={14} aria-hidden="true" />}
              >
                Retry
              </Button>
            </Group>
          </Alert>
        )}

        {isLoading && (
          <div aria-busy="true" aria-label="Loading post performance" className="insights-posts-skeleton">
            <Skeleton height={44} radius="sm" />
            <Skeleton height={44} radius="sm" />
            <Skeleton height={44} radius="sm" />
          </div>
        )}

        {!isLoading && !isError && posts.length === 0 && (
          <div className="insights-panel-empty" data-testid="insights-posts-empty">
            {platformFilter === 'THREADS'
              ? 'No published Threads post insights found yet. Click '
              : platformFilter === 'ALL'
                ? 'No published post insights found across Instagram or Threads yet. Click '
                : 'No published post insights found for this account yet. Click '}
            <strong>Collect Now</strong> after publishing to populate per-post metrics.
          </div>
        )}

        {!isLoading && !isError && posts.length > 0 && visiblePosts.length === 0 && (
          <div className="insights-panel-empty" data-testid="insights-posts-no-matches">
            No posts match your current filters.{' '}
            <button
              type="button"
              className="insights-inline-link-btn"
              onClick={clearFilters}
            >
              Clear filters
            </button>
          </div>
        )}

        {!isLoading && !isError && visiblePosts.length > 0 && (
          <div className="insights-posts-table-wrap">
            <table className="insights-posts-table">
              <thead>
                <tr>
                  <th scope="col">Post</th>
                  <th scope="col">Format</th>
                  {SORT_HEADERS.map((col) => {
                    const isSorted = sortKey === col.key;
                    return (
                      <th
                        key={col.key}
                        scope="col"
                        className="insights-posts-num-col"
                        aria-sort={
                          isSorted
                            ? sortDir === 'desc'
                              ? 'descending'
                              : 'ascending'
                            : 'none'
                        }
                      >
                        <button
                          type="button"
                          className={`insights-sort-btn${isSorted ? ' is-active' : ''}`}
                          onClick={() => handleSort(col.key)}
                          data-testid={`insights-posts-sort-${col.key}`}
                        >
                          <span>{col.label}</span>
                          {renderSortIcon(col.key)}
                        </button>
                      </th>
                    );
                  })}
                  <th scope="col" className="insights-posts-action-col">
                    Queue
                  </th>
                </tr>
              </thead>
              <tbody>
                {visiblePosts.map((post) => {
                  const isThreads = post.platform === 'THREADS';
                  const account =
                    !isThreads && post.instagramAccountId
                      ? accountsById.get(post.instagramAccountId)
                      : undefined;
                  const threadsAccount =
                    isThreads && post.threadsAccountId
                      ? threadsAccountsById?.get(post.threadsAccountId)
                      : undefined;
                  const displayMediaId = isThreads ? post.threadsMediaId : post.instagramMediaId;
                  const safeThumb =
                    post.thumbnailUrl &&
                    isSafeExternalHttpUrl(post.thumbnailUrl) &&
                    !brokenThumbUrls.has(post.thumbnailUrl)
                      ? post.thumbnailUrl
                      : null;
                  const isDeletedJobOrphan =
                    post.jobId !== null && post.topic === null && post.mediaFormat === null;
                  const hasTopic = Boolean(post.topic && post.topic.trim());
                  const displayTitle = hasTopic ? post.topic!.trim() : 'Orphaned insight';
                  const formatBadge = formatMediaFormatLabel(post.mediaFormat);
                  return (
                    <tr key={post.id} data-testid={`insights-post-row-${post.id}`}>
                      <td className="insights-posts-post-cell">
                        <div className="insights-post-identity">
                          <div className="insights-post-thumb" aria-hidden="true">
                            {safeThumb ? (
                              <img
                                src={safeThumb}
                                alt=""
                                loading="lazy"
                                onError={() => {
                                  setBrokenThumbUrls((prev) => {
                                    if (prev.has(safeThumb)) return prev;
                                    const next = new Set(prev);
                                    next.add(safeThumb);
                                    return next;
                                  });
                                }}
                              />
                            ) : (
                              <ImageOff size={15} />
                            )}
                          </div>
                          <div className="insights-post-meta">
                            <span
                              className={`insights-post-title${
                                hasTopic ? '' : ' is-orphan'
                              }`}
                            >
                              {displayTitle}
                            </span>
                            <div className="insights-post-chips">
                              {(isThreads || platformFilter === 'ALL') && (
                                <span
                                  className={`insights-badge ${
                                    isThreads ? 'insights-badge-emerald' : 'insights-badge-cyan'
                                  } insights-count-badge`}
                                  data-testid={`insights-post-platform-${post.id}`}
                                >
                                  {isThreads ? 'THREADS' : 'IG'}
                                </span>
                              )}
                              {threadsAccount && (
                                <span className="insights-badge insights-badge-neutral insights-count-badge">
                                  {formatAccountHandle(threadsAccount.handle, threadsAccount.id)}
                                </span>
                              )}
                              {account && (
                                <span className="insights-badge insights-badge-neutral insights-count-badge">
                                  {formatAccountHandle(account.handle, account.id)}
                                </span>
                              )}
                              {post.pillar && (
                                <span className="insights-badge insights-badge-cyan insights-count-badge">
                                  {post.pillar}
                                </span>
                              )}
                              {post.tone && (
                                <span className="insights-badge insights-badge-violet insights-count-badge">
                                  {post.tone}
                                </span>
                              )}
                              {!hasTopic && displayMediaId && (
                                <span className="insights-post-sub">
                                  ID: {displayMediaId}
                                </span>
                              )}
                              {hasTopic && isThreads && post.threadsMediaId && (
                                <span
                                  className="insights-post-sub"
                                  data-testid={`insights-post-threads-media-id-${post.id}`}
                                >
                                  Threads ID: {post.threadsMediaId}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="insights-badge insights-badge-neutral">
                          {formatBadge}
                        </span>
                      </td>
                      <td className="insights-posts-num-col">{formatCompactMetric(post.views)}</td>
                      <td className="insights-posts-num-col">{formatCompactMetric(post.reach)}</td>
                      <td className="insights-posts-num-col">{formatCompactMetric(post.likes)}</td>
                      <td className="insights-posts-num-col">
                        {formatCompactMetric(post.comments)}
                      </td>
                      <td className="insights-posts-num-col">{formatCompactMetric(post.saved)}</td>
                      <td className="insights-posts-num-col">{formatCompactMetric(post.shares)}</td>
                      <td className="insights-posts-num-col insights-posts-score">
                        {formatEngagementScore(post.engagementScore)}
                      </td>
                      <td className="insights-posts-num-col insights-posts-time">
                        {formatCapturedTimestamp(post.capturedAt)}
                      </td>
                      <td className="insights-posts-action-col">
                        {post.jobId && !isDeletedJobOrphan ? (
                          <Link
                            to={`/queue?jobId=${encodeURIComponent(post.jobId)}`}
                            className="insights-queue-row-link"
                            aria-label={`View ${displayTitle} in Queue`}
                            data-testid={`insights-post-queue-link-${post.jobId}`}
                          >
                            <span>View in Queue</span>
                            <ArrowRight size={12} aria-hidden="true" />
                          </Link>
                        ) : isDeletedJobOrphan ? (
                          <span
                            className="insights-post-sub"
                            title="Linked job no longer exists in Queue"
                          >
                            Deleted
                          </span>
                        ) : (
                          <span className="insights-post-sub">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </article>
    </section>
  );
}
