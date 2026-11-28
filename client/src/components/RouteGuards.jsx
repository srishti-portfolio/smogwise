import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export function PageLoader({ label = 'Loading…' }) {
  return (
    <div className="page-loader" role="status">
      <span className="haze-loader" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

/** Authorization gate for the app: anonymous visitors are sent to sign in. */
export function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <PageLoader label="Checking your session…" />;
  if (status !== 'authenticated') return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

/** Login and signup are only for signed-out visitors. */
export function PublicOnlyRoute() {
  const { status } = useAuth();
  if (status === 'loading') return <PageLoader label="Checking your session…" />;
  if (status === 'authenticated') return <Navigate to="/" replace />;
  return <Outlet />;
}
