import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell.jsx';
import { PageLoader, ProtectedRoute, PublicOnlyRoute } from './components/RouteGuards.jsx';
import HomePage from './pages/HomePage.jsx';
import LoginPage from './pages/LoginPage.jsx';

// Route-level code splitting: only Home and Login ship in the first bundle.
const AssistantPage = lazy(() => import('./pages/AssistantPage.jsx'));
const YouPage = lazy(() => import('./pages/YouPage.jsx'));
const SignupPage = lazy(() => import('./pages/SignupPage.jsx'));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage.jsx'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage.jsx'));

export default function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route element={<PublicOnlyRoute />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
        </Route>
        <Route element={<ProtectedRoute />}>
          <Route element={<AppShell />}>
            <Route index element={<HomePage />} />
            {/* One optional-segment route keeps the page (and its chat list) mounted between chats. */}
            <Route path="assistant/:chatId?" element={<AssistantPage />} />
            <Route path="you" element={<YouPage />} />
          </Route>
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}
