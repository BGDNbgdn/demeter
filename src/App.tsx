import { Suspense, lazy, useEffect, useLayoutEffect } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { BottomNav } from './components/BottomNav';
import { SwipeNav } from './components/SwipeNav';
import { useNavigationRendered } from './components/navigation';
import { forgetScrollPosition } from './components/ui/scrollLock';
import { Overlays } from './components/Overlays';
import { Notice } from './components/ui/misc';
import { FoodsPage } from './features/foods/FoodsPage';
import { RecipeEditorPage } from './features/recipes/RecipeEditorPage';
import { RecipesPage } from './features/recipes/RecipesPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { TodayPage } from './features/today/TodayPage';
import { CookedPage } from './features/kitchen/CookedPage';
import { FridgePage, PantryPage } from './features/kitchen/StockPage';
import { PlanPage } from './features/kitchen/PlanPage';
import { ShopPage } from './features/kitchen/ShopPage';
import { useAppStore } from './hooks/useAppStore';
import { useTheme } from './hooks/useTheme';
import { useVisualViewport } from './hooks/useVisualViewport';
import { UpdateBanner } from './components/UpdateBanner';
import { ErrorBoundary } from './components/ErrorBoundary';
import { initSync } from './lib/sync/orchestrator';

const loadHistory = () => import('./features/history/HistoryPage');
const loadReview = () => import('./features/history/ReviewPage');
const HistoryPage = lazy(loadHistory);
const ReviewPage = lazy(loadReview);

/**
 * A different page starts at the top. The same screen changing its address (a new recipe getting its id when
 * you save it) must NOT move you.
 */
function RouteEffects() {
  const { pathname, state } = useLocation();
  useNavigationRendered();
  useLayoutEffect(() => {
    if ((state as { keepScroll?: boolean } | null)?.keepScroll) return;
    forgetScrollPosition();
    window.scrollTo(0, 0);
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export default function App() {
  const init = useAppStore(s => s.init);
  const ready = useAppStore(s => s.ready);
  const loadError = useAppStore(s => s.loadError);
  useTheme();
  useVisualViewport();
  useEffect(() => { void init().then(() => initSync()); }, [init]);
  // fetch the lazily loaded pages while idle, so moving to them never shows a "Loading…" flash
  useEffect(() => {
    const t = window.setTimeout(() => { void loadHistory(); void loadReview(); }, 1500);
    return () => window.clearTimeout(t);
  }, []);

  if (!ready) {
    return <div className="min-h-screen flex items-center justify-center text-muted" role="status">Loading…</div>;
  }
  return (
    <ErrorBoundary>
    <HashRouter>
      <RouteEffects />
      <SwipeNav />
      <div className="min-h-[100dvh] pb-[calc(112px+env(safe-area-inset-bottom))]">
        {loadError && <div className="p-4 pt-safe"><Notice tone="error">{loadError}</Notice></div>}
        <UpdateBanner />
        <Suspense fallback={<div className="p-10 text-center text-muted">Loading…</div>}>
          <Routes>
            <Route path="/" element={<TodayPage />} />
            <Route path="/foods" element={<FoodsPage />} />
            <Route path="/recipes" element={<RecipesPage />} />
            <Route path="/recipes/:id" element={<RecipeEditorPage />} />
            <Route path="/fridge" element={<FridgePage />} />
            <Route path="/pantry" element={<PantryPage />} />
            <Route path="/cooked" element={<CookedPage />} />
            <Route path="/plan" element={<PlanPage />} />
            <Route path="/shop" element={<ShopPage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/review" element={<ReviewPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </div>
      <BottomNav />
      <Overlays />
    </HashRouter>
    </ErrorBoundary>
  );
}
