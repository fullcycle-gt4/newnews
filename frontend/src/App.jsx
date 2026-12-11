import { useEffect } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { ConfigPage } from '@/pages/ConfigPage';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { HomePage } from '@/pages/HomePage';
import { NewsPage } from '@/pages/NewsPage';
import { RegisterPage } from '@/pages/RegisterPage';
import { LoginPage } from '@/pages/LoginPage';
import { useNavigationStore, useUserStore } from '@/stores';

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
          <Route path="/config" element={<ConfigPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/login" element={<LoginPage />} />
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
