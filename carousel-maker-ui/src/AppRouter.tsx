import { Suspense, lazy } from 'react';
import { HashRouter, Link, Navigate, Route, Routes, useLocation, useMatch } from 'react-router-dom';
import {
  Alert,
  AppShell,
  Badge,
  Burger,
  Button,
  Center,
  Divider,
  Drawer,
  Group,
  Loader,
  NavLink,
  Stack,
  Text,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import {
  AlertTriangle,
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

const routes = [
  { to: '/', label: 'Editor', icon: Layers3, end: true },
  { to: '/auto', label: 'Generate', icon: Sparkles, end: false },
  { to: '/auto-queue', label: 'Planner', icon: CalendarClock, end: false },
  { to: '/queue', label: 'Queue', icon: ListChecks, end: false },
  { to: '/insights', label: 'Analytics', icon: BarChart3, end: false },
] as const;

function AccountsNavButton({
  onNavigate,
  fullWidth = false,
}: {
  onNavigate?: () => void;
  fullWidth?: boolean;
}) {
  const { accounts, worstStatus, openAccountsModal } = useInstagramAccounts();
  const tone = getHealthStatusTone(worstStatus);
  const title =
    accounts.length === 0
      ? 'Manage Instagram accounts (none connected)'
      : `Manage Instagram accounts (${accounts.length} connected, worst status: ${worstStatus})`;

  return (
    <Button
      variant="default"
      size="sm"
      fullWidth={fullWidth}
      leftSection={<Users size={16} aria-hidden="true" />}
      rightSection={<span className={`ig-status-dot ig-status-dot--${tone}`} aria-hidden="true" />}
      onClick={() => {
        openAccountsModal();
        onNavigate?.();
      }}
      title={title}
      data-testid="btn-nav-accounts"
      style={{ flexShrink: 0 }}
    >
      <Text component="span" size="sm" visibleFrom="sm">
        Instagram accounts
      </Text>
      <Text component="span" size="sm" hiddenFrom="sm">
        Accounts
      </Text>
    </Button>
  );
}

function WorkspaceNavItem({
  to,
  label,
  icon: Icon,
  end,
  onNavigate,
}: {
  to: string;
  label: string;
  icon: typeof Layers3;
  end: boolean;
  onNavigate?: () => void;
}) {
  const match = useMatch({ path: to, end });

  return (
    <NavLink
      component={Link}
      to={to}
      label={label}
      leftSection={<Icon size={17} aria-hidden="true" />}
      active={Boolean(match)}
      onClick={onNavigate}
    />
  );
}

function WorkspaceNavigation({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Stack gap={4}>
      {routes.map((route) => (
        <WorkspaceNavItem key={route.to} {...route} onNavigate={onNavigate} />
      ))}
    </Stack>
  );
}

function WorkspaceShell() {
  const [drawerOpened, { toggle: toggleDrawer, close: closeDrawer }] = useDisclosure(false);

  return (
    <AppShell
      header={{ height: 60 }}
      navbar={{ width: 240, breakpoint: 'sm', collapsed: { mobile: true } }}
      padding={0}
    >
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between" wrap="nowrap" gap="xs">
          <Group gap="xs" wrap="nowrap" style={{ minWidth: 0 }}>
            <Burger opened={drawerOpened} onClick={toggleDrawer} hiddenFrom="sm" size="sm" />
            <Badge variant="light" radius="sm" size="md" style={{ flexShrink: 0 }}>GO-AI</Badge>
            <Text size="sm" fw={600} truncate="end">Studio</Text>
          </Group>
          <AccountsNavButton onNavigate={closeDrawer} />
        </Group>
      </AppShell.Header>

      <AppShell.Navbar p="md">
        <Stack h="100%" gap="xs">
          <Text size="xs" fw={700} c="dimmed" tt="uppercase">
            Workspace
          </Text>
          <WorkspaceNavigation />
        </Stack>
      </AppShell.Navbar>

      <Drawer
        opened={drawerOpened}
        onClose={closeDrawer}
        title={<Text fw={700}>Carousel Studio</Text>}
        padding="md"
        size="min(88vw, 320px)"
      >
        <Stack gap="sm">
          <Text size="xs" fw={700} c="dimmed" tt="uppercase">
            Workspace
          </Text>
          <WorkspaceNavigation onNavigate={closeDrawer} />
          <Divider my="xs" />
          <AccountsNavButton onNavigate={closeDrawer} fullWidth />
        </Stack>
      </Drawer>

      <AppShell.Main className="workspace-main">
        <WorkspaceRoutes />
      </AppShell.Main>
    </AppShell>
  );
}

function RouteFallback() {
  return (
    <Center p="xl" mih={240} role="status" aria-live="polite">
      <Group gap="sm">
        <Loader size="sm" />
        <Text size="sm" c="dimmed">
          Loading workspace…
        </Text>
      </Group>
    </Center>
  );
}

function WorkspaceRoutes() {
  const location = useLocation();
  return (
    <ErrorBoundary
      resetKey={location.pathname}
      fallback={({ message, reset }) => (
        <Center p="xl" mih={320} role="alert">
          <Alert
            color="red"
            variant="light"
            title="Workspace View Error"
            icon={<AlertTriangle size={18} />}
            maw={520}
            w="100%"
          >
            <Stack gap="sm">
              <Text size="sm">
                {message || 'Something unexpected interrupted this page. Your saved drafts remain safe.'}
              </Text>
              <Group gap="sm">
                <Button size="xs" onClick={reset}>
                  Reload view
                </Button>
                <Button component={Link} to="/" size="xs" variant="default" onClick={reset}>
                  Go to Editor
                </Button>
              </Group>
            </Stack>
          </Alert>
        </Center>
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
