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
    <div className="flex flex-col gap-5">
      {/* Flagship photographic hero banner */}
      <div className="relative rounded-card overflow-hidden border border-rule shadow-card bg-navy">
        <img
          src="/images/hero-logistics.jpg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="hero-scrim relative grid lg:grid-cols-12 gap-6 lg:gap-8 items-center p-6 lg:p-10">
          <section className="lg:col-span-7 flex flex-col gap-4 max-w-2xl text-paper">
            <span className="self-start inline-flex items-center px-3 py-1 rounded-pill bg-signal text-paper text-xs font-semibold">
              Express Shipment &amp; Delivery Platform
            </span>
            <h1 className="text-3xl lg:text-3xl font-bold text-paper tracking-tight">
              Ship smarter. Track every parcel to the door.
            </h1>
            <p className="text-base lg:text-lg text-paper/85">
              Book parcels in seconds, assign drivers with live availability, and share scannable
              real-time waybills from pickup to doorstep delivery.
            </p>
            <ul className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-paper/20">
              <li>
                <p className="text-sm font-semibold text-paper">Safe booking</p>
                <p className="text-xs text-paper/75 mt-1">Idempotent requests prevent duplicates</p>
              </li>
              <li>
                <p className="text-sm font-semibold text-paper">Live dispatch</p>
                <p className="text-xs text-paper/75 mt-1">Atomic assignment avoids conflicts</p>
              </li>
              <li>
                <p className="text-sm font-semibold text-paper">Barcode waybills</p>
                <p className="text-xs text-paper/75 mt-1">Scannable Code 39 print labels</p>
              </li>
            </ul>
          </section>

          <section
            aria-label="Get started"
            className="lg:col-span-5 bg-paper text-ink border border-rule rounded-card shadow-panel p-5"
          >
            {error && (
              <Notice tone="danger" className="mb-3 max-w-none">
                {error}
              </Notice>
            )}

            {DEMO_MODE && DEMO_PASSWORD ? (
              <>
                <div className="mb-3">
                  <h2 className="text-base font-semibold text-ink">Open a workspace</h2>
                  <p className="text-xs text-muted mt-0.5">
                    Try LogiFlow instantly with one of the three role accounts.
                  </p>
                </div>
                <ul className="divide-y divide-rule border-t border-rule">
                  {DEMO_LOGINS.map((account) => (
                    <li
                      key={account.key}
                      className="py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-ink text-sm">{account.title}</p>
                        <p className="text-xs text-muted">{account.description}</p>
                      </div>
                      <Button
                        variant={account.variant}
                        working={signingInKey === account.key}
                        workingLabel="Signing in…"
                        disabled={signingInKey !== null}
                        onClick={() => void handleDemoLogin(account.key, account.email)}
                        className="w-full sm:w-auto shrink-0 text-sm whitespace-nowrap"
                      >
                        {account.button}
                      </Button>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <div className="flex flex-col gap-3">
                <h2 className="text-base font-semibold text-ink">Get started</h2>
                <p className="text-sm text-muted">
                  Sign in to track your shipments or create a customer account to book parcels.
                </p>
                <div className="flex flex-wrap gap-3 pt-1">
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
              </div>
            )}
          </section>
        </div>
      </div>

      <section className="bg-paper border border-rule rounded-card shadow-card p-5">
        <h2 className="text-base font-semibold text-ink mb-4">How a shipment moves</h2>
        <ol className="grid grid-cols-1 md:grid-cols-5 gap-5">
          {STEPS.map((step, index) => (
            <li key={step.status} className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2 text-ink">
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-pill bg-ground text-xs font-semibold text-ink tabular-nums shrink-0">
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

      <footer className="border-t border-rule pt-4 text-sm text-muted flex flex-wrap items-center justify-between gap-4">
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
