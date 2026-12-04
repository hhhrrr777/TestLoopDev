import { lazy, Suspense } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppProvider } from './state/AppProvider';
import { AppShell } from './components/layout/AppShell';
import { PageSkeleton } from './components/common/PageSkeleton';
import OverviewPage from './pages/overview/OverviewPage';

const ProductionPage = lazy(() => import('./pages/production/ProductionPage'));
const SafetyPage = lazy(() => import('./pages/safety/SafetyPage'));
const EnergyPage = lazy(() => import('./pages/energy/EnergyPage'));

function RedirectToOverview() {
  const location = useLocation();
  return <Navigate to={{ pathname: '/overview', search: location.search }} replace />;
}

export default function App() {
  return (
    <HashRouter>
      <AppProvider>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<RedirectToOverview />} />
            <Route path="overview" element={<OverviewPage />} />
            <Route
              path="production"
              element={
                <Suspense fallback={<PageSkeleton kpiCount={5} kind="production" />}>
                  <ProductionPage />
                </Suspense>
              }
            />
            <Route
              path="safety"
              element={
                <Suspense fallback={<PageSkeleton kpiCount={6} kind="safety" />}>
                  <SafetyPage />
                </Suspense>
              }
            />
            <Route
              path="energy"
              element={
                <Suspense fallback={<PageSkeleton kpiCount={5} kind="energy" />}>
                  <EnergyPage />
                </Suspense>
              }
            />
            <Route path="*" element={<RedirectToOverview />} />
          </Route>
        </Routes>
      </AppProvider>
    </HashRouter>
  );
}
