import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import type { PublicUser } from '../api/types';

export interface AppHeaderProps {
  user: PublicUser | null;
  onSignOut: () => void;
}

export function AppHeader({ user, onSignOut }: AppHeaderProps) {
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  const onBookingScreen = location.pathname === '/shipments/new';

  const navLinkClass = (path: string) => {
    const active =
      location.pathname === path || (path !== '/' && location.pathname.startsWith(`${path}/`));
    return `min-h-(--size-tap) inline-flex items-center font-label text-base text-ink underline-offset-8 ${
      active
        ? 'font-semibold underline decoration-2'
        : 'font-medium no-underline hover:underline hover:decoration-2'
    }`;
  };

  return (
    <header className="bg-signal border-b-2 border-ink text-ink print:hidden sticky top-0 z-30">
      <div className="w-full max-w-(--size-layout) mx-auto px-4 lg:px-6 py-2 min-h-16 flex flex-wrap items-center gap-x-6 gap-y-2">
        <Link
          to="/"
          className="font-label text-2xl font-semibold text-ink no-underline shrink-0 tracking-tight inline-flex items-center gap-2"
        >
          <span
            aria-hidden="true"
            className="inline-flex items-center justify-center w-8 h-8 bg-ink text-signal text-sm font-semibold rounded-control"
          >
            LF
          </span>
          <span>LogiFlow</span>
        </Link>

        {!user && (
          <nav aria-label="Main" className="flex items-center gap-5 ml-auto">
            <Link
              to="/login"
              aria-current={location.pathname === '/login' ? 'page' : undefined}
              className={navLinkClass('/login')}
            >
              Sign in
            </Link>
            <Link
              to="/register"
              aria-current={location.pathname === '/register' ? 'page' : undefined}
              className={navLinkClass('/register')}
            >
              Register
            </Link>
          </nav>
        )}

        {user?.role === 'CUSTOMER' && (
          <nav aria-label="Main" className="flex flex-wrap items-center gap-x-5 gap-y-1 w-full lg:w-auto lg:ml-auto">
            <Link
              to="/shipments"
              aria-current={location.pathname === '/shipments' ? 'page' : undefined}
              className={navLinkClass('/shipments')}
            >
              Shipments
            </Link>
            {onBookingScreen ? (
              <Link
                to="/shipments/new"
                aria-current="page"
                className={navLinkClass('/shipments/new')}
              >
                Book a shipment
              </Link>
            ) : (
              <Link
                to="/shipments/new"
                className="inline-flex items-center justify-center min-h-(--size-tap) px-4 py-2 rounded-control bg-ink border border-ink text-paper font-medium no-underline hover:opacity-90"
              >
                Book a shipment
              </Link>
            )}
            <div className="flex items-center gap-4 ml-auto lg:ml-2">
              <span className="text-sm font-medium text-ink truncate max-w-40">{user.name}</span>
              <button
                type="button"
                onClick={onSignOut}
                className="link-quiet min-h-(--size-tap) inline-flex items-center cursor-pointer bg-transparent border-0 p-0 whitespace-nowrap"
              >
                Sign out
              </button>
            </div>
          </nav>
        )}

        {user?.role === 'ADMIN' && (
          <>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              className="lg:hidden ml-auto min-h-(--size-tap) px-3 border border-ink rounded-control bg-paper text-ink font-medium cursor-pointer"
            >
              Menu
            </button>
            <nav
              aria-label="Main"
              className={`${menuOpen ? 'flex' : 'hidden'} lg:flex flex-col lg:flex-row lg:items-center gap-x-5 gap-y-1 w-full lg:w-auto lg:ml-auto pb-2 lg:pb-0`}
            >
              <Link
                to="/admin/dashboard"
                aria-current={location.pathname === '/admin/dashboard' ? 'page' : undefined}
                onClick={() => setMenuOpen(false)}
                className={navLinkClass('/admin/dashboard')}
              >
                Dashboard
              </Link>
              <Link
                to="/admin/shipments"
                aria-current={location.pathname === '/admin/shipments' ? 'page' : undefined}
                onClick={() => setMenuOpen(false)}
                className={navLinkClass('/admin/shipments')}
              >
                Shipments
              </Link>
              <Link
                to="/admin/drivers"
                aria-current={location.pathname === '/admin/drivers' ? 'page' : undefined}
                onClick={() => setMenuOpen(false)}
                className={navLinkClass('/admin/drivers')}
              >
                Drivers
              </Link>
              <Link
                to="/admin/audit-log"
                aria-current={location.pathname === '/admin/audit-log' ? 'page' : undefined}
                onClick={() => setMenuOpen(false)}
                className={navLinkClass('/admin/audit-log')}
              >
                Audit log
              </Link>
              <Link
                to="/admin/failed-jobs"
                aria-current={location.pathname === '/admin/failed-jobs' ? 'page' : undefined}
                onClick={() => setMenuOpen(false)}
                className={navLinkClass('/admin/failed-jobs')}
              >
                Failed jobs
              </Link>
              <Link
                to="/admin/sent-emails"
                aria-current={location.pathname === '/admin/sent-emails' ? 'page' : undefined}
                onClick={() => setMenuOpen(false)}
                className={navLinkClass('/admin/sent-emails')}
              >
                Sent emails
              </Link>
              <div className="flex items-center gap-4 lg:ml-2 border-t border-ink pt-2 mt-1 lg:border-0 lg:pt-0 lg:mt-0">
                <span className="text-sm font-medium text-ink truncate max-w-40">{user.name}</span>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onSignOut();
                  }}
                  className="link-quiet min-h-(--size-tap) inline-flex items-center cursor-pointer bg-transparent border-0 p-0 whitespace-nowrap"
                >
                  Sign out
                </button>
              </div>
            </nav>
          </>
        )}

        {user?.role === 'DRIVER' && (
          <nav aria-label="Main" className="flex flex-wrap items-center gap-x-5 gap-y-1 w-full lg:w-auto lg:ml-auto">
            <Link
              to="/driver"
              aria-current={location.pathname === '/driver' ? 'page' : undefined}
              className={navLinkClass('/driver')}
            >
              Current delivery
            </Link>
            <Link
              to="/driver/history"
              aria-current={location.pathname === '/driver/history' ? 'page' : undefined}
              className={navLinkClass('/driver/history')}
            >
              History
            </Link>
            <div className="flex items-center gap-4 ml-auto lg:ml-2">
              <span className="text-sm font-medium text-ink truncate max-w-36">{user.name}</span>
              <button
                type="button"
                onClick={onSignOut}
                className="link-quiet min-h-(--size-tap) inline-flex items-center cursor-pointer bg-transparent border-0 p-0 whitespace-nowrap"
              >
                Sign out
              </button>
            </div>
          </nav>
        )}
      </div>
    </header>
  );
}
