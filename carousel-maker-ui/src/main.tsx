import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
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

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AppRouter />
    </QueryClientProvider>
  </StrictMode>,
);
