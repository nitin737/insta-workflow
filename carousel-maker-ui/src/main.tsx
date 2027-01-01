import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Alert, Badge, createTheme, MantineProvider, Tooltip } from '@mantine/core';
import '@mantine/core/styles.css';
import './index.css';
import './styles/auto-generator.css';
import './styles/auto-queue.css';
import './styles/queue.css';
import './styles/publish-modal.css';
import './styles/drafts.css';
import './styles/brand-kits.css';
import './styles/slide-blocks.css';
import './styles/slide-strip.css';
import './styles/insights.css';
import './styles/instagram-accounts.css';
import './styles/static-formats.css';
import './styles/base-slide.css';
import AppRouter from './AppRouter';

const studioTheme = createTheme({
  primaryColor: 'cyan',
  fontFamily: "'Space Grotesk', 'Segoe UI', system-ui, sans-serif",
  fontFamilyMonospace: "'JetBrains Mono', ui-monospace, 'Cascadia Code', Menlo, monospace",
  defaultRadius: 'sm',
  colors: {
    dark: [
      '#F8FAFC', // 0: primary text
      '#CBD5E1', // 1: secondary text
      '#94A3B8', // 2: dimmed / muted text
      '#475569', // 3: subtle muted
      '#30363D', // 4: hairline border
      '#222D40', // 5: hover / active border
      '#161E2E', // 6: elevated card surface
      '#0D1117', // 7: app canvas & code surface
      '#090D16', // 8: nav / recessed input
      '#05070C', // 9: deep void / media backdrop
    ],
    yellow: [
      '#FEF8EC', // 0
      '#FCECC8', // 1
      '#F5D596', // 2: warning ink
      '#E0B05C', // 3: light badge text
      '#C98E32', // 4: outline / light-color
      '#B37822', // 5: status-warning / borders / icons
      '#986218', // 6: filled / light-bg base
      '#7C4E12', // 7
      '#603B0D', // 8
      '#452908', // 9
    ],
    red: [
      '#FDF2F2', // 0
      '#F9D8D8', // 1
      '#F0B4B4', // 2: danger ink
      '#DC8A8A', // 3: light badge text
      '#C56666', // 4: outline / light-color
      '#A84A4A', // 5: status-danger / borders / icons
      '#8D3838', // 6: filled / light-bg base
      '#722B2B', // 7
      '#582020', // 8
      '#3F1616', // 9
    ],
  },
  components: {
    Alert: Alert.extend({
      defaultProps: {
        radius: 'sm',
        p: 'xs',
      },
    }),
    Badge: Badge.extend({
      defaultProps: {
        radius: 'sm',
      },
    }),
    Tooltip: Tooltip.extend({
      defaultProps: {
        withArrow: true,
        openDelay: 250,
      },
    }),
  },
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
    mutations: {
      retry: false,
    },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <MantineProvider theme={studioTheme} defaultColorScheme="dark">
        <AppRouter />
      </MantineProvider>
    </QueryClientProvider>
  </StrictMode>,
);
