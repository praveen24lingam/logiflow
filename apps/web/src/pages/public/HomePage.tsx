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
    <div className="flex flex-col gap-8 lg:gap-10">
      <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-center pt-2 lg:pt-6">
        <section className="lg:col-span-7 flex flex-col gap-5 max-w-2xl">
          <span className="self-start inline-flex items-center px-3 py-1 rounded-pill bg-signal-tint text-signal text-xs font-semibold">
            Shipment &amp; Delivery Platform
          </span>
          <h1 className="text-3xl lg:text-3xl font-semibold text-ink tracking-tight">
            Ship smarter. Track every parcel to the door.
          </h1>
          <p className="text-lg text-muted">
            LogiFlow is a shipment platform for fast, reliable courier operations. Customers book
            in seconds, dispatch assigns drivers with live availability, and every delivery step is
            recorded cleanly.
          </p>
          <ul className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <li className="border-t border-rule pt-3">
              <p className="text-sm font-semibold text-ink">Safe booking</p>
              <p className="text-xs text-muted mt-1">Idempotent requests prevent duplicates</p>
            </li>
            <li className="border-t border-rule pt-3">
              <p className="text-sm font-semibold text-ink">Live dispatch</p>
              <p className="text-xs text-muted mt-1">Atomic assignment avoids double-booking</p>
            </li>
            <li className="border-t border-rule pt-3">
              <p className="text-sm font-semibold text-ink">Barcode waybills</p>
              <p className="text-xs text-muted mt-1">Scannable Code 39 labels ready to print</p>
            </li>
          </ul>
        </section>

        <section
          aria-label="Get started"
          className="lg:col-span-5 bg-paper border border-rule rounded-card shadow-card p-6"
        >
          {error && (
            <Notice tone="danger" className="mb-4">
              {error}
            </Notice>
          )}

          {DEMO_MODE && DEMO_PASSWORD ? (
            <>
              <div className="mb-4">
                <h2 className="text-lg font-semibold text-ink">Open a workspace</h2>
                <p className="text-sm text-muted mt-1">
                  Try LogiFlow instantly with one of the three role accounts.
                </p>
              </div>
              <ul className="divide-y divide-rule border-t border-rule">
                {DEMO_LOGINS.map((account) => (
                  <li
                    key={account.key}
                    className="py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                  >
                    <div>
                      <p className="font-semibold text-ink text-sm">{account.title}</p>
                      <p className="text-xs text-muted mt-0.5">{account.description}</p>
                    </div>
                    <Button
                      variant={account.variant}
                      working={signingInKey === account.key}
                      workingLabel="Signing in…"
                      disabled={signingInKey !== null}
                      onClick={() => void handleDemoLogin(account.key, account.email)}
                      className="w-full sm:w-auto shrink-0 text-sm"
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
                className="inline-flex items-center justify-center min-h-(--size-tap) px-5 py-2 rounded-control bg-signal text-paper font-medium no-underline hover:bg-signal-press transition-colors"
              >
                Sign in
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center justify-center min-h-(--size-tap) px-5 py-2 rounded-control border border-control bg-paper text-ink font-medium no-underline hover:bg-ground transition-colors"
              >
                Register
              </Link>
            </div>
          )}
        </section>
      </div>

      <section className="bg-paper border border-rule rounded-card shadow-card p-6">
        <h2 className="text-lg font-semibold text-ink mb-5">How a shipment moves</h2>
        <ol className="grid grid-cols-1 md:grid-cols-5 gap-6">
          {STEPS.map((step, index) => (
            <li key={step.status} className="flex flex-col gap-2">
              <div className="flex items-center gap-2.5 text-ink">
                <span className="inline-flex items-center justify-center w-7 h-7 rounded-pill bg-ground text-xs font-semibold text-ink tabular-nums shrink-0">
                  {index + 1}
                </span>
                <StatusMark status={step.status} className="w-4 h-4 shrink-0 text-signal" />
                <span className="font-semibold text-sm">{step.title}</span>
              </div>
              <p className="text-xs text-muted">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <footer className="border-t border-rule pt-5 text-sm text-muted flex flex-wrap items-center justify-between gap-4">
        <p>LogiFlow is a portfolio project. It is not a real courier company.</p>
        <a
          href="https://github.com/praveen24lingam/logiflow"
          className="text-signal font-medium no-underline hover:underline"
          target="_blank"
          rel="noreferrer"
        >
          Source code
        </a>
      </footer>
    </div>
  );
}
