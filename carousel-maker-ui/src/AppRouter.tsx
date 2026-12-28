import { Suspense, lazy } from 'react';
import { HashRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { Users } from 'lucide-react';
import {
  InstagramAccountsProvider,
  useInstagramAccounts,
} from './context/InstagramAccountsContext';
import { getHealthStatusTone } from './utils/instagramAccountHelpers';
import { normalizeHashRoutePath } from './utils/queueHelpers';

const App = lazy(() => import('./App'));
const AutoGeneratorPage = lazy(() => import('./pages/AutoGeneratorPage'));
const QueuePage = lazy(() => import('./pages/QueuePage'));
const InsightsPage = lazy(() => import('./pages/InsightsPage'));
const AiReelStudioPage = lazy(() => import('./pages/AiReelStudioPage'));

// Preserve direct dev navigation to `/auto`, `/queue`, and `/insights` without a hash by normalizing once before HashRouter mounts
const normalizedHashRoute = normalizeHashRoutePath(window.location.pathname, window.location.hash);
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
            <NavLink to="/queue" className={navLinkClass}>
              Publish Queue
            </NavLink>
            <NavLink to="/insights" className={navLinkClass}>
              Insights
            </NavLink>
            <NavLink to="/ai-reel-studio" className={navLinkClass}>
              AI Reel Studio
            </NavLink>
          </div>
          <AccountsNavButton />
        </nav>

        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<App />} />
            <Route path="/auto" element={<AutoGeneratorPage />} />
            <Route path="/queue" element={<QueuePage />} />
            <Route path="/insights" element={<InsightsPage />} />
            <Route path="/ai-reel-studio" element={<AiReelStudioPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </HashRouter>
    </InstagramAccountsProvider>
  );
}
