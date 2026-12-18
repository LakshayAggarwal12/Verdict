import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { LoadingScreen } from '../components/common/LoadingSpinner.jsx';
import { ShieldAlert } from 'lucide-react';

export function ProtectedRoute({ children, requiredCapability = null }) {
  const { isAuthenticated, loading, can, session } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LoadingScreen label="Verifying session..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }

  if (requiredCapability && !can(requiredCapability)) {
    return (
      <div className="mx-auto max-w-xl py-16 px-4 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-zinc-100">
          Access Restricted
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-zinc-400">
          Your assigned role (<span className="font-mono font-medium">{session?.role}</span>) does not have
          permission to access this workspace section.
        </p>
      </div>
    );
  }

  return children;
}

export function GuestRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) {
    return <LoadingScreen label="Loading VERDICT..." />;
  }
  if (isAuthenticated) {
    return <Navigate to="/app/dashboard" replace />;
  }
  return children;
}
