import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from './auth-context';

/** Lets signed-in users through; everyone else goes to the login page. */
export function ProtectedRoute() {
  const { session, retry } = useAuth();
  const location = useLocation();

  switch (session.status) {
    case 'restoring':
      return (
        <p role="status" className="p-8 text-center">
          Loading your session…
        </p>
      );
    case 'unreachable':
      return (
        <div role="alert" className="mx-auto max-w-sm p-8 text-center">
          <p>{session.message}</p>
          <button type="button" className="btn-primary mt-4" onClick={retry}>
            Try again
          </button>
        </div>
      );
    case 'anonymous': {
      // Remember the page so login can return to it, unless the user chose to leave.
      const state = session.signedOut ? undefined : { from: location.pathname + location.search };
      return <Navigate to="/login" replace state={state} />;
    }
    default:
      return <Outlet />;
  }
}

/** Use inside ProtectedRoute. The server enforces the role; this hides the page. */
export function AdminRoute() {
  const { session } = useAuth();
  const isAdmin = session.status === 'authenticated' && session.user.role === 'ADMIN';
  return isAdmin ? <Outlet /> : <Navigate to="/" replace />;
}
