import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createTheme, MantineProvider } from '@mantine/core';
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

const theme = createTheme({
  primaryColor: 'cyan',
  fontFamily: "Space Grotesk, 'Segoe UI', system-ui, sans-serif",
  fontFamilyMonospace: "JetBrains Mono, ui-monospace, Menlo, monospace",
  defaultRadius: 'sm',
  colors: {
    cyan: [
      '#ECFEFF',
      '#CFFAFE',
      '#A5F3FC',
      '#67E8F9',
      '#22D3EE',
      '#00ADD8',
      '#0891B2',
      '#0E7490',
      '#155E75',
      '#164E63',
    ],
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <MantineProvider theme={theme} defaultColorScheme="dark">
        <AppRouter />
      </MantineProvider>
    </QueryClientProvider>
  </StrictMode>,
);
