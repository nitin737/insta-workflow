import { Suspense, lazy } from 'react';
import { HashRouter, Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Users } from 'lucide-react';
import ErrorBoundary from './components/ErrorBoundary';
import { InstagramAccountsProvider } from './context/InstagramAccountsProvider';
import { useInstagramAccounts } from './context/InstagramAccountsContext';
import { getHealthStatusTone } from './utils/instagramAccountHelpers';
import { normalizeHashRoutePath } from './utils/queueHelpers';
import './styles/auto-queue-v2-tz.css';

const App = lazy(() => import('./App'));
const AutoGeneratorPage = lazy(() => import('./pages/AutoGeneratorPage'));
const AutoQueuePage = lazy(() => import('./pages/AutoQueuePage'));
const QueuePage = lazy(() => import('./pages/QueuePage'));
const InsightsPage = lazy(() => import('./pages/InsightsPage'));

// Preserve direct dev navigation to `/auto`, `/auto-queue`, `/queue`, and `/insights` without a hash by normalizing once before HashRouter mounts
const normalizedHashRoute = normalizeHashRoutePath(
  window.location.pathname,
  window.location.hash,
  window.location.search,
);
if (normalizedHashRoute) {
  window.history.replaceState(null, '', normalizedHashRoute);
}

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `route-nav-link ${isActive ? 'active' : ''}`;

function AccountsNavButton() {
  const { accounts, worstStatus, openAccountsModal } = useInstagramAccounts();
  const tone = getHealthStatusTone(worstStatus);
  const title =
    accounts.length === 0
      ? 'Manage Instagram accounts (none connected)'
      : `Manage Instagram accounts (${accounts.length} connected, worst status: ${worstStatus})`;

  return (
    <button
      type="button"
      className="route-nav-accounts-btn"
      onClick={() => openAccountsModal()}
      title={title}
      data-testid="btn-nav-accounts"
    >
      <Users size={14} aria-hidden="true" />
      <span>Accounts</span>
      <span
        className={`ig-status-dot ig-status-dot--${tone}`}
        aria-hidden="true"
      />
    </button>
  );
}

function RouteFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: 'var(--font-mono)',
        fontSize: '0.82rem',
        color: 'var(--color-neutral-muted)',
        padding: '32px',
      }}
    >
      Loading workspace…
    </div>
  );
}

function WorkspaceRoutes() {
  const location = useLocation();
  return (
    <ErrorBoundary
      resetKey={location.pathname}
      fallback={({ message, reset }) => (
        <main
          role="alert"
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '32px 16px',
          }}
        >
          <div className="error-boundary-box" style={{ maxWidth: 520, width: '100%' }}>
            <strong className="error-boundary-title">Workspace View Error</strong>
            <p style={{ marginTop: 6, marginBottom: 14, color: 'var(--color-text-secondary)' }}>
              {message || 'Something unexpected interrupted this page. Your saved drafts remain safe.'}
            </p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={reset}>
                Reload view
              </button>
              <Link to="/" className="btn btn-sm" onClick={reset}>
                Go to Classic Studio
              </Link>
            </div>
          </div>
        </main>
      )}
    >
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<App />} />
          <Route path="/auto" element={<AutoGeneratorPage />} />
          <Route path="/auto-queue" element={<AutoQueuePage />} />
          <Route path="/queue" element={<QueuePage />} />
          <Route path="/insights" element={<InsightsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}

export default function AppRouter() {
  return (
    <InstagramAccountsProvider>
      <HashRouter>
        <nav className="route-nav" aria-label="Workspace pages">
          <span className="route-nav-brand">Workspace</span>
          <div className="route-nav-links">
            <NavLink to="/" end className={navLinkClass}>
              Classic Studio
            </NavLink>
            <NavLink to="/auto" className={navLinkClass}>
              Auto-Generate (API)
            </NavLink>
            <NavLink to="/auto-queue" className={navLinkClass}>
              Auto-Queue
            </NavLink>
            <NavLink to="/queue" className={navLinkClass}>
              Publish Queue
            </NavLink>
            <NavLink to="/insights" className={navLinkClass}>
              Insights
            </NavLink>
          </div>
          <AccountsNavButton />
        </nav>

        <WorkspaceRoutes />
      </HashRouter>
    </InstagramAccountsProvider>
  );
}
