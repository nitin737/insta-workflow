import { useCallback, useMemo, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { SegmentedControl } from '@mantine/core';
import AutoQueuePanel from '../components/AutoQueuePanel';
import ThreadsAutoQueuePanel from '../components/auto-queue/ThreadsAutoQueuePanel';
import {
  buildAutoQueueSearchParams,
  parseAutoQueueSearchParams,
  type AutoQueueUrlPatch,
} from '../utils/autoQueueTimezoneHelpers';
import '../styles/auto-queue-v2-tz.css';

export default function AutoQueuePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const platform: 'instagram' | 'threads' =
    searchParams.get('platform') === 'threads' ? 'threads' : 'instagram';
  const urlState = useMemo(() => parseAutoQueueSearchParams(searchParams), [searchParams]);
  const searchParamsRef = useRef(searchParams);
  searchParamsRef.current = searchParams;

  const handleUrlStateChange = useCallback(
    (patch: AutoQueueUrlPatch, opts?: { replace?: boolean }) => {
      const next = buildAutoQueueSearchParams(searchParamsRef.current, patch);
      if (next.toString() !== searchParamsRef.current.toString()) {
        searchParamsRef.current = next;
        setSearchParams(next, { replace: opts?.replace ?? false });
      }
    },
    [setSearchParams],
  );

  return (
    <div className="aq-page-shell" data-testid="auto-queue-page">
      <header className="aq-page-header">
        <div className="logo-container">
          <div>
            <h1 className="app-title">Planner</h1>
            <p className="aq-page-header-subtitle">
              Per-account schedules, night-before generation, and review desk.
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <SegmentedControl
            size="xs"
            value={platform}
            onChange={(val) => {
              const next = val === 'threads' ? 'threads' : 'instagram';
              const updated = new URLSearchParams(searchParamsRef.current);
              if (next === 'threads') updated.set('platform', 'threads');
              else updated.delete('platform');
              searchParamsRef.current = updated;
              setSearchParams(updated, { replace: false });
            }}
            data={[
              { label: 'Instagram', value: 'instagram' },
              { label: 'Threads', value: 'threads' },
            ]}
            aria-label="Planner platform switcher"
            data-testid="aq-platform-switcher"
          />
          <Link to="/auto" className="aq-inline-route-link" data-testid="link-open-manual-generator">
            Generate →
          </Link>
        </div>
      </header>

      {platform === 'threads' ? (
        <ThreadsAutoQueuePanel />
      ) : (
        <AutoQueuePanel
          urlState={urlState}
          onUrlStateChange={handleUrlStateChange}
        />
      )}
    </div>
  );
}
