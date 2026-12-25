import { HashRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import App from './App';
import AutoGeneratorPage from './pages/AutoGeneratorPage';

// Preserve direct dev navigation to `/auto` without a hash by normalizing once before HashRouter mounts
if (!window.location.hash) {
  const path = window.location.pathname.toLowerCase();
  if (path === '/auto' || path === '/auto/') {
    window.history.replaceState(null, '', '/#/auto');
  }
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
        </div>
      </nav>

      <Routes>
        <Route path="/" element={<App />} />
        <Route path="/auto" element={<AutoGeneratorPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  );
}
