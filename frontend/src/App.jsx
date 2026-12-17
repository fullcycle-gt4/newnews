import { useEffect } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import { ConfigPage } from '@/pages/ConfigPage';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { HomePage } from '@/pages/HomePage';
import { NewsPage } from '@/pages/NewsPage';
import { RegisterPage } from '@/pages/RegisterPage';
import { LoginPage } from '@/pages/LoginPage';
import { useNavigationStore, useUserStore } from '@/stores';

function RequireAuth({ children }) {
  const location = useLocation();
  const user = useUserStore((state) => state.user);
  const hasHydrated = useUserStore((state) => state.hasHydrated);

  if (!hasHydrated) {
    return (
      <main className="min-vh-100 d-flex align-items-center justify-content-center">
        <output className="spinner-border text-primary">
          <span className="visually-hidden">Verificando sessão...</span>
        </output>
      </main>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}

/**
 * Root application component.
 * Bootstraps global application state (navigation items and user session)
 * and establishes client-side page routing.
 */
export function App() {
  const loadNavigation = useNavigationStore((state) => state.loadNavigation);
  const hydrateUser = useUserStore((state) => state.hydrateUser);

  // Bootstrap global state on app mount: load navigation items and user session
  useEffect(() => {
    loadNavigation();
    hydrateUser();
  }, [loadNavigation, hydrateUser]);

  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/news" element={<NewsPage />} />
          <Route
            path="/config"
            element={
              <RequireAuth>
                <ConfigPage />
              </RequireAuth>
            }
          />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/login" element={<LoginPage />} />
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
