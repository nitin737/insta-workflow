import { HashRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import App from './App';
import AutoGeneratorPage from './pages/AutoGeneratorPage';
import InsightsPage from './pages/InsightsPage';
import QueuePage from './pages/QueuePage';
import { normalizeHashRoutePath } from './utils/queueHelpers';

// Preserve direct dev navigation to `/auto`, `/queue`, and `/insights` without a hash by normalizing once before HashRouter mounts
const normalizedHashRoute = normalizeHashRoutePath(window.location.pathname, window.location.hash);
if (normalizedHashRoute) {
  window.history.replaceState(null, '', normalizedHashRoute);
}

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `route-nav-link ${isActive ? 'active' : ''}`;

export default function AppRouter() {
  return (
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
        </div>
      </nav>

      <Routes>
        <Route path="/" element={<App />} />
        <Route path="/auto" element={<AutoGeneratorPage />} />
        <Route path="/queue" element={<QueuePage />} />
        <Route path="/insights" element={<InsightsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  );
}
