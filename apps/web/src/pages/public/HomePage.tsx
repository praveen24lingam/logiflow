import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { apiFetch } from '../../api/client';
import type { AuthResponse } from '../../api/types';
import { homePathForRole, useAuth } from '../../auth/AuthProvider';
import { Button } from '../../components/Button';
import { Notice } from '../../components/Notice';
import { StatusMark } from '../../components/StatusMark';

const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true';
const DEMO_PASSWORD = import.meta.env.VITE_DEMO_PASSWORD ?? '';

const DEMO_LOGINS = [
  {
    key: 'customer',
    title: 'Customer',
    description: 'Book and track parcels',
    button: 'Open as customer',
    email: 'customer@logiflow.example',
    variant: 'main' as const,
  },
  {
    key: 'admin',
    title: 'Dispatch admin',
    description: 'Assign drivers and see every shipment',
    button: 'Open as admin',
    email: 'admin@logiflow.example',
    variant: 'plain' as const,
  },
  {
    key: 'driver',
    title: 'Driver',
    description: 'Report progress on a phone',
    button: 'Open as driver',
    email: 'driver@logiflow.example',
    variant: 'plain' as const,
  },
];

const STEPS = [
  { status: 'BOOKED' as const, title: 'Booked', text: 'The customer enters sender, receiver and parcel details.' },
  { status: 'ASSIGNED' as const, title: 'Driver assigned', text: 'Dispatch assigns one free driver to the shipment.' },
  { status: 'PICKED_UP' as const, title: 'Picked up', text: 'The driver collects the parcel from the sender.' },
  { status: 'IN_TRANSIT' as const, title: 'In transit', text: 'The driver reports the parcel is on the way.' },
  { status: 'DELIVERED' as const, title: 'Delivered', text: 'The parcel reaches the receiver and the driver is free again.' },
];

export function HomePage() {
  const { user, loading, setSession } = useAuth();
  const navigate = useNavigate();
  const [signingInKey, setSigningInKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'LogiFlow';
    // Quietly wake the free-tier API as soon as the home page renders.
    void fetch('/api/health').catch(() => undefined);
  }, []);

  if (!loading && user) {
    return <Navigate to={homePathForRole(user.role)} replace />;
  }

  const handleDemoLogin = async (key: string, email: string) => {
    setError(null);
    setSigningInKey(key);
    try {
      const data = await apiFetch<AuthResponse>('/api/auth/login', {
        method: 'POST',
        skipAuth: true,
        body: { email, password: DEMO_PASSWORD },
      });
      setSession(data);
      navigate(homePathForRole(data.user.role), { replace: true });
    } catch {
      setError('Could not sign in to the demo account. Try again in a minute.');
    } finally {
      setSigningInKey(null);
    }
  };

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <div className="grid lg:grid-cols-2 gap-6 lg:gap-10 items-start pt-0 lg:pt-2">
        <section className="flex flex-col gap-4 max-w-prose">
          <h1 className="font-label text-3xl font-semibold text-ink">
            Book a parcel, assign a driver, follow it to the door.
          </h1>
          <p className="text-lg text-ink">
            LogiFlow is a shipment system for a small courier company. Customers book, dispatch
            assigns a driver, and the driver reports each step.
          </p>
        </section>

        <section aria-label="Get started" className="bg-paper border border-ink p-5 lg:p-6">
          {error && (
            <Notice tone="danger" className="mb-4">
              {error}
            </Notice>
          )}

          {DEMO_MODE && DEMO_PASSWORD ? (
            <>
              <h2 className="font-label text-xl font-semibold text-ink mb-2">Demo logins</h2>
              <ul className="divide-y divide-rule">
                {DEMO_LOGINS.map((account) => (
                  <li
                    key={account.key}
                    className="py-3 flex flex-col gap-3 md:flex-row md:items-center md:justify-between md:gap-4"
                  >
                    <div>
                      <p className="font-medium text-ink">{account.title}</p>
                      <p className="text-sm text-muted">{account.description}</p>
                    </div>
                    <Button
                      variant={account.variant}
                      working={signingInKey === account.key}
                      workingLabel="Signing in…"
                      disabled={signingInKey !== null}
                      onClick={() => void handleDemoLogin(account.key, account.email)}
                      className="w-full md:w-auto shrink-0"
                    >
                      {account.button}
                    </Button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="flex flex-wrap gap-3">
              <Link
                to="/login"
                className="inline-flex items-center justify-center min-h-(--size-tap) px-4 py-2 rounded-control bg-signal border border-ink text-ink font-medium no-underline hover:bg-signal-press"
              >
                Sign in
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center justify-center min-h-(--size-tap) px-4 py-2 rounded-control border border-control bg-paper text-ink font-medium no-underline hover:bg-ground"
              >
                Register
              </Link>
            </div>
          )}
        </section>
      </div>

      <section className="border-t border-ink pt-6">
        <h2 className="font-label text-xl font-semibold text-ink mb-4">How a shipment moves</h2>
        <ol className="grid grid-cols-1 md:grid-cols-5 gap-4 md:gap-6">
          {STEPS.map((step) => (
            <li key={step.status} className="flex flex-col gap-2 border-t-4 border-ink pt-3">
              <div className="flex items-center gap-2 text-ink">
                <StatusMark status={step.status} className="w-5 h-5 shrink-0" />
                <span className="font-medium">{step.title}</span>
              </div>
              <p className="text-sm text-muted">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <footer className="border-t border-rule pt-4 text-sm text-muted flex flex-wrap items-center justify-between gap-4">
        <p>LogiFlow is a portfolio project. It is not a real courier company.</p>
        <a
          href="https://github.com/praveen24lingam/logiflow"
          className="link-quiet text-muted"
          target="_blank"
          rel="noreferrer"
        >
          Source code
        </a>
      </footer>
    </div>
  );
}
