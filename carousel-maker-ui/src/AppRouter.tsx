import { Suspense, lazy } from 'react';
import { HashRouter, Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import {
  AppShell,
  Burger,
  Drawer,
  Group,
  Stack,
  Text,
  UnstyledButton,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import {
  BarChart3,
  CalendarClock,
  Layers3,
  ListChecks,
  Sparkles,
  Users,
} from 'lucide-react';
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
  `workspace-route-link ${isActive ? 'active' : ''}`;

const routes = [
  { to: '/', label: 'Classic Studio', icon: Layers3, end: true },
  { to: '/auto', label: 'Auto-Generate', icon: Sparkles, end: false },
  { to: '/auto-queue', label: 'Auto-Queue', icon: CalendarClock, end: false },
  { to: '/queue', label: 'Publish Queue', icon: ListChecks, end: false },
  { to: '/insights', label: 'Insights', icon: BarChart3, end: false },
] as const;

function AccountsNavButton({ onNavigate }: { onNavigate?: () => void }) {
  const { accounts, worstStatus, openAccountsModal } = useInstagramAccounts();
  const tone = getHealthStatusTone(worstStatus);
  const title =
    accounts.length === 0
      ? 'Manage Instagram accounts (none connected)'
      : `Manage Instagram accounts (${accounts.length} connected, worst status: ${worstStatus})`;

  return (
    <UnstyledButton
      className="workspace-account-button"
      onClick={() => {
        openAccountsModal();
        onNavigate?.();
      }}
      title={title}
      data-testid="btn-nav-accounts"
    >
      <Users size={16} aria-hidden="true" />
      <span>Instagram accounts</span>
      <span className={`ig-status-dot ig-status-dot--${tone}`} aria-hidden="true" />
    </UnstyledButton>
  );
}

function WorkspaceNavigation({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Stack gap={4} className="workspace-navigation">
      {routes.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={navLinkClass}
          onClick={onNavigate}
        >
          <Icon size={17} aria-hidden="true" />
          <span>{label}</span>
        </NavLink>
      ))}
    </Stack>
  );
}

function WorkspaceShell() {
  const [drawerOpened, { toggle: toggleDrawer, close: closeDrawer }] = useDisclosure(false);

  return (
    <AppShell
      header={{ height: 64 }}
      navbar={{ width: 232, breakpoint: 'sm', collapsed: { mobile: true } }}
      padding={0}
      className="workspace-shell"
    >
      <AppShell.Header className="workspace-header">
        <Group h="100%" px="md" justify="space-between">
          <Group gap="sm">
            <Burger opened={drawerOpened} onClick={toggleDrawer} hiddenFrom="sm" size="sm" />
            <div className="workspace-mobile-brand">
              <span className="workspace-brand-mark">GO-AI</span>
              <Text size="sm" fw={600}>Studio</Text>
            </div>
          </Group>
          <AccountsNavButton onNavigate={closeDrawer} />
        </Group>
      </AppShell.Header>

      <AppShell.Navbar className="workspace-sidebar">
        <Stack h="100%" p="md">
          <div className="workspace-brand">
            <span className="workspace-brand-mark">GO-AI</span>
            <Text fw={700} size="lg">Studio</Text>
          </div>
          <Text className="workspace-section-label" mt="lg" mb="xs">WORKSPACE</Text>
          <WorkspaceNavigation />
        </Stack>
      </AppShell.Navbar>

      <Drawer
        opened={drawerOpened}
        onClose={closeDrawer}
        title={<Text fw={700}>Carousel Studio</Text>}
        padding="md"
        size="min(88vw, 320px)"
        className="workspace-mobile-drawer"
      >
        <Text className="workspace-section-label" mt="sm" mb="xs">WORKSPACE</Text>
        <WorkspaceNavigation onNavigate={closeDrawer} />
        <div className="workspace-drawer-account">
          <AccountsNavButton onNavigate={closeDrawer} />
        </div>
      </Drawer>

      <AppShell.Main className="workspace-main">
        <WorkspaceRoutes />
      </AppShell.Main>
    </AppShell>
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
        <WorkspaceShell />
      </HashRouter>
    </InstagramAccountsProvider>
  );
}
