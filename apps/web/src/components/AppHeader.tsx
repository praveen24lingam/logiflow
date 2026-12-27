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

  return (
    <header className="bg-paper border-b-2 border-ink print:hidden">
      <div className="max-w-(--size-sheet) mx-auto px-4 lg:px-8 py-2 flex flex-wrap items-center gap-x-6 gap-y-2">
        <Link to="/" className="font-label text-2xl font-semibold text-ink no-underline">
          LogiFlow
        </Link>

        {!user && (
          <nav aria-label="Main" className="flex items-center gap-5 ml-auto">
            <Link to="/login" className="link-quiet min-h-(--size-tap) inline-flex items-center">
              Sign in
            </Link>
            <Link to="/register" className="link-quiet min-h-(--size-tap) inline-flex items-center">
              Register
            </Link>
          </nav>
        )}

        {user?.role === 'CUSTOMER' && (
          <nav aria-label="Main" className="flex flex-wrap items-center gap-x-5 gap-y-1 w-full lg:w-auto lg:ml-auto">
            <Link to="/shipments" className="link-quiet min-h-(--size-tap) inline-flex items-center">
              Shipments
            </Link>
            {onBookingScreen ? (
              <Link to="/shipments/new" className="link-quiet min-h-(--size-tap) inline-flex items-center">
                Book a shipment
              </Link>
            ) : (
              <Link
                to="/shipments/new"
                className="inline-flex items-center justify-center min-h-(--size-tap) px-4 py-2 rounded-control bg-signal border border-ink text-ink font-medium no-underline hover:bg-signal-press"
              >
                Book a shipment
              </Link>
            )}
            <span className="text-sm text-muted ml-auto lg:ml-2">{user.name}</span>
            <button
              type="button"
              onClick={onSignOut}
              className="link-quiet min-h-(--size-tap) inline-flex items-center cursor-pointer bg-transparent border-0 p-0"
            >
              Sign out
            </button>
          </nav>
        )}

        {user?.role === 'ADMIN' && (
          <>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              className="lg:hidden ml-auto min-h-(--size-tap) px-3 border border-control rounded-control bg-paper text-ink font-medium cursor-pointer"
            >
              Menu
            </button>
            <nav
              aria-label="Main"
              className={`${menuOpen ? 'flex' : 'hidden'} lg:flex flex-col lg:flex-row lg:items-center gap-x-5 gap-y-1 w-full lg:w-auto lg:ml-auto pb-2 lg:pb-0`}
            >
              <Link
                to="/admin/shipments"
                onClick={() => setMenuOpen(false)}
                className="link-quiet min-h-(--size-tap) inline-flex items-center"
              >
                Shipments
              </Link>
              <Link
                to="/admin/drivers"
                onClick={() => setMenuOpen(false)}
                className="link-quiet min-h-(--size-tap) inline-flex items-center"
              >
                Drivers
              </Link>
              <span className="text-sm text-muted lg:ml-2">{user.name}</span>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onSignOut();
                }}
                className="link-quiet min-h-(--size-tap) inline-flex items-center cursor-pointer bg-transparent border-0 p-0 self-start lg:self-auto"
              >
                Sign out
              </button>
            </nav>
          </>
        )}

        {user?.role === 'DRIVER' && (
          <nav aria-label="Main" className="flex flex-wrap items-center gap-x-5 gap-y-1 w-full lg:w-auto lg:ml-auto">
            <Link to="/driver" className="link-quiet min-h-(--size-tap) inline-flex items-center">
              Current delivery
            </Link>
            <Link to="/driver/history" className="link-quiet min-h-(--size-tap) inline-flex items-center">
              History
            </Link>
            <span className="text-sm text-muted ml-auto lg:ml-2">{user.name}</span>
            <button
              type="button"
              onClick={onSignOut}
              className="link-quiet min-h-(--size-tap) inline-flex items-center cursor-pointer bg-transparent border-0 p-0"
            >
              Sign out
            </button>
          </nav>
        )}
      </div>
    </header>
  );
}
