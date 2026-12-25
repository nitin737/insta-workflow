import { useEffect, useState } from 'react';
import App from './App';
import AutoGeneratorPage from './pages/AutoGeneratorPage';

type RouteKey = 'studio' | 'auto';

const resolveRouteFromLocation = (): RouteKey => {
  const hash = window.location.hash.replace(/^#/, '').toLowerCase();
  if (hash === '/auto' || hash === '/auto/' || hash.startsWith('/auto?') || hash.startsWith('/auto/?')) {
    return 'auto';
  }
  const path = window.location.pathname.toLowerCase();
  if (!hash && (path === '/auto' || path === '/auto/')) {
    return 'auto';
  }
  return 'studio';
};

export default function AppRouter() {
  const [route, setRoute] = useState<RouteKey>(resolveRouteFromLocation);

  useEffect(() => {
    const syncRoute = () => setRoute(resolveRouteFromLocation());
    window.addEventListener('hashchange', syncRoute);
    window.addEventListener('popstate', syncRoute);
    return () => {
      window.removeEventListener('hashchange', syncRoute);
      window.removeEventListener('popstate', syncRoute);
    };
  }, []);

  const navigate = (target: RouteKey) => {
    const nextHash = target === 'auto' ? '#/auto' : '#/';
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    setRoute(target);
  };

  return (
    <>
      <nav className="route-nav" aria-label="Workspace pages">
        <span className="route-nav-brand">Workspace</span>
        <div className="route-nav-links">
          <a
            href="#/"
            className={`route-nav-link ${route === 'studio' ? 'active' : ''}`}
            aria-current={route === 'studio' ? 'page' : undefined}
            onClick={(e) => {
              e.preventDefault();
              navigate('studio');
            }}
          >
            Classic Studio
          </a>
          <a
            href="#/auto"
            className={`route-nav-link ${route === 'auto' ? 'active' : ''}`}
            aria-current={route === 'auto' ? 'page' : undefined}
            onClick={(e) => {
              e.preventDefault();
              navigate('auto');
            }}
          >
            Auto-Generate (API)
          </a>
        </div>
      </nav>

      {route === 'auto' ? <AutoGeneratorPage /> : <App />}
    </>
  );
}
