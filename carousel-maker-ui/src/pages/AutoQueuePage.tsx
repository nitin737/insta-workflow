import { useCallback, useMemo, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AutoQueuePanel from '../components/AutoQueuePanel';
import {
  buildAutoQueueSearchParams,
  parseAutoQueueSearchParams,
  type AutoQueueUrlPatch,
} from '../utils/autoQueueTimezoneHelpers';
import '../styles/auto-queue-v2-tz.css';

export default function AutoQueuePage() {
  const [searchParams, setSearchParams] = useSearchParams();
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
          <div className="logo-badge auto-logo-badge">AUTO-QUEUE</div>
          <div>
            <h1 className="app-title">Daily Auto-Queue</h1>
            <p className="aq-page-header-subtitle">
              Per-account schedules, night-before generation, and review desk.
            </p>
          </div>
        </div>
        <Link to="/auto" className="aq-inline-route-link" data-testid="link-open-manual-generator">
          Manual Generator →
        </Link>
      </header>

      <AutoQueuePanel
        urlState={urlState}
        onUrlStateChange={handleUrlStateChange}
      />
    </div>
  );
}
