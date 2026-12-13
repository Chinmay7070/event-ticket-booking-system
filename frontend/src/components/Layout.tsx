import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import { useAuth } from '../features/auth/auth-context';

const navLink = ({ isActive }: { isActive: boolean }) =>
  `rounded-full px-4 py-2 font-bold whitespace-nowrap transition-colors ${
    isActive ? 'bg-ink text-paper' : 'hover:bg-line'
  }`;

/** The header and page frame of every signed-in page. */
export function Layout() {
  const { session, logout } = useAuth();
  const navigate = useNavigate();
  if (session.status !== 'authenticated') {
    return null;
  }
  const { user } = session;

  function logOut() {
    logout();
    void navigate('/login');
  }

  return (
    <div className="min-h-screen">
      <a href="#content" className="skip-link">
        Skip to content
      </a>
      <header className="border-line bg-paper border-b">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <Link to="/" className="font-display text-coral text-3xl font-extrabold">
            Marquee
          </Link>
          <div className="ml-auto flex min-w-0 items-center gap-3">
            <span className="text-muted max-w-40 truncate font-medium">{user.name}</span>
            <button type="button" className="btn-secondary" onClick={logOut}>
              Log out
            </button>
          </div>
          <nav aria-label="Main" className="order-last flex w-full gap-1 md:order-none md:w-auto">
            <NavLink to="/" end className={navLink}>
              Events
            </NavLink>
            <NavLink to="/bookings" className={navLink}>
              My Bookings
            </NavLink>
            {user.role === 'ADMIN' && (
              <NavLink to="/admin" className={navLink}>
                Admin
              </NavLink>
            )}
          </nav>
        </div>
      </header>
      <main id="content" className="mx-auto max-w-6xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
