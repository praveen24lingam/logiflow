import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { ApiError, apiFetch } from '../../api/client';
import type { AuthResponse } from '../../api/types';
import { homePathForRole, useAuth } from '../../auth/AuthProvider';
import { Button } from '../../components/Button';
import { Field } from '../../components/Field';
import { Notice } from '../../components/Notice';
import { TextInput } from '../../components/TextInput';

const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true';
const DEMO_PASSWORD = import.meta.env.VITE_DEMO_PASSWORD ?? '';

const DEMO_ACCOUNTS = [
  {
    key: 'customer',
    role: 'Customer',
    label: 'Open as customer',
    email: 'customer@logiflow.example',
    description: 'Book and track parcels',
  },
  {
    key: 'admin',
    role: 'Dispatch admin',
    label: 'Open as admin',
    email: 'admin@logiflow.example',
    description: 'Assign drivers and see every shipment',
  },
  {
    key: 'driver',
    role: 'Driver',
    label: 'Open as driver',
    email: 'driver@logiflow.example',
    description: 'Report progress on a phone',
  },
] as const;

export function LoginPage() {
  const { user, setSession, sessionMessage, clearSessionMessage } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const rawFrom = (location.state as { from?: string } | null)?.from;
  const from = sessionMessage ? rawFrom : undefined;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [showForgotNote, setShowForgotNote] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [demoLoadingKey, setDemoLoadingKey] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Sign in | LogiFlow';
  }, []);

  if (user) {
    return <Navigate to={from ?? homePathForRole(user.role)} replace />;
  }

  const submitCredentials = async (
    targetEmail: string,
    targetPassword: string,
    alwaysHome = false,
  ) => {
    const data = await apiFetch<AuthResponse>('/api/auth/login', {
      method: 'POST',
      skipAuth: true,
      body: { email: targetEmail, password: targetPassword },
    });
    setSession(data);
    navigate(alwaysHome ? homePathForRole(data.user.role) : (from ?? homePathForRole(data.user.role)), {
      replace: true,
    });
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    clearSessionMessage();
    setFormError(null);

    const nextErrors: { email?: string; password?: string } = {};
    if (!email.trim()) nextErrors.email = 'Enter your email address.';
    if (!password) nextErrors.password = 'Enter your password.';
    setFieldErrors(nextErrors);

    if (nextErrors.email || nextErrors.password) {
      const firstId = nextErrors.email ? 'login-email' : 'login-password';
      document.getElementById(firstId)?.focus();
      return;
    }

    setSubmitting(true);
    try {
      await submitCredentials(email.trim(), password);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'RATE_LIMITED') {
          const minutes = err.retryAfterSeconds
            ? Math.max(1, Math.ceil(err.retryAfterSeconds / 60))
            : 15;
          setFormError(`Too many failed attempts. Try again in ${minutes} minutes.`);
        } else if (err.code === 'INVALID_CREDENTIALS') {
          setFormError('Email or password is wrong. Check both and try again.');
        } else {
          setFormError(err.message);
        }
      } else {
        setFormError('Could not sign in right now. Try again in a moment.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (key: string, demoEmail: string) => {
    setFormError(null);
    setDemoLoadingKey(key);
    try {
      await submitCredentials(demoEmail, DEMO_PASSWORD, true);
    } catch {
      setFormError('Could not sign in to the demo account. Try again in a minute.');
    } finally {
      setDemoLoadingKey(null);
    }
  };

  const busy = submitting || demoLoadingKey !== null;
  const showDemoColumn = DEMO_MODE && Boolean(DEMO_PASSWORD);

  return (
    <div className="mx-auto w-full max-w-(--size-auth) mt-1 lg:mt-2">
      <section className="bg-paper border border-rule rounded-card shadow-card overflow-hidden grid lg:grid-cols-12">
        {/* Left Enterprise Branding Panel */}
        <aside className="lg:col-span-5 bg-navy text-paper p-6 lg:p-8 flex flex-col justify-between gap-6">
          <div className="flex flex-col gap-6">
            <div className="inline-flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="inline-flex items-center justify-center w-9 h-9 bg-signal text-paper text-sm font-bold rounded-control"
              >
                LF
              </span>
              <span className="text-xl font-semibold tracking-tight">LogiFlow</span>
            </div>

            <div className="flex flex-col gap-3">
              <h2 className="text-2xl font-semibold tracking-tight text-paper">
                Modern shipment control for growing courier teams.
              </h2>
              <p className="text-sm text-paper/75">
                Book parcels safely, assign free drivers without conflicts, and share scannable
                real-time waybills from pickup to door.
              </p>
            </div>

            {/* Minimal geometric logistics network route visual */}
            <div className="hidden lg:block pt-2">
              <svg
                viewBox="0 0 320 120"
                className="w-full h-auto text-paper/20"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M28 88 C 80 28, 130 28, 168 58 S 250 96, 292 34"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeDasharray="4 4"
                />
                <circle cx="28" cy="88" r="6" className="fill-signal" />
                <circle cx="28" cy="88" r="12" stroke="currentColor" strokeWidth="1.5" />
                <circle cx="168" cy="58" r="5" className="fill-paper" />
                <circle cx="292" cy="34" r="6" className="fill-delivered" />
                <circle cx="292" cy="34" r="12" stroke="currentColor" strokeWidth="1.5" />
                <text x="16" y="112" fontSize="11" className="fill-paper/70" fontFamily="Inter, Arial, sans-serif">
                  Bengaluru
                </text>
                <text x="148" y="42" fontSize="11" className="fill-paper/70" fontFamily="Inter, Arial, sans-serif">
                  Pune Hub
                </text>
                <text x="256" y="18" fontSize="11" className="fill-paper/70" fontFamily="Inter, Arial, sans-serif">
                  Mumbai
                </text>
              </svg>
            </div>
          </div>

          <ul className="hidden lg:flex flex-col gap-3 border-t border-paper/15 pt-5 text-xs text-paper/80">
            <li className="flex items-center gap-2.5">
              <span className="w-1.5 h-1.5 rounded-pill bg-signal shrink-0" aria-hidden="true" />
              <span>Transactional booking with idempotency protection</span>
            </li>
            <li className="flex items-center gap-2.5">
              <span className="w-1.5 h-1.5 rounded-pill bg-signal shrink-0" aria-hidden="true" />
              <span>Single-driver active delivery enforcement</span>
            </li>
            <li className="flex items-center gap-2.5">
              <span className="w-1.5 h-1.5 rounded-pill bg-signal shrink-0" aria-hidden="true" />
              <span>Scannable Code 39 barcodes &amp; printable waybills</span>
            </li>
          </ul>
        </aside>

        {/* Right Sign-in Form Panel */}
        <div className="lg:col-span-7 p-6 lg:p-8 flex flex-col justify-center gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-ink tracking-tight">Sign in</h1>
            <p className="text-sm text-muted mt-1">
              Enter your credentials to access your LogiFlow workspace.
            </p>
          </div>

          {(sessionMessage || formError) && (
            <div className="flex flex-col gap-3">
              {sessionMessage && <Notice tone="info" className="max-w-none">{sessionMessage}</Notice>}
              {formError && <Notice tone="danger" className="max-w-none">{formError}</Notice>}
            </div>
          )}

          <form
            onSubmit={(event) => {
              void handleSubmit(event);
            }}
            noValidate
            className="flex flex-col gap-3"
          >
            <Field id="login-email" label="Email address" error={fieldErrors.email}>
              <TextInput
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="you@company.com"
                value={email}
                hasError={Boolean(fieldErrors.email)}
                disabled={busy}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (fieldErrors.email) {
                    setFieldErrors((prev) => ({ ...prev, email: undefined }));
                  }
                }}
              />
            </Field>

            <Field id="login-password" label="Password" error={fieldErrors.password}>
              <div className="relative">
                <TextInput
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  hasError={Boolean(fieldErrors.password)}
                  disabled={busy}
                  className="pr-11"
                  onChange={(event) => {
                    setPassword(event.target.value);
                    if (fieldErrors.password) {
                      setFieldErrors((prev) => ({ ...prev, password: undefined }));
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  disabled={busy}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute right-1 top-1/2 -translate-y-1/2 min-h-9 min-w-9 inline-flex items-center justify-center rounded-control text-muted hover:text-ink hover:bg-ground cursor-pointer bg-transparent border-0"
                >
                  {showPassword ? (
                    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a21.77 21.77 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a21.85 21.85 0 0 1-2.16 3.19" />
                      <path d="M1 1l22 22" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
            </Field>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-sm text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(event) => setRememberMe(event.target.checked)}
                  disabled={busy}
                />
                Remember me
              </label>
              <button
                type="button"
                onClick={() => setShowForgotNote((prev) => !prev)}
                className="text-sm font-medium text-signal hover:underline cursor-pointer bg-transparent border-0 p-0"
              >
                Forgot password?
              </button>
            </div>

            {showForgotNote && (
              <Notice tone="info" className="max-w-none">
                Password resets are handled by your dispatch administrator. In demo mode, use one
                of the quick role logins below.
              </Notice>
            )}

            <Button
              type="submit"
              variant="main"
              working={submitting}
              workingLabel="Signing in…"
              disabled={busy}
              className="mt-1 w-full"
            >
              Sign in
            </Button>

            <p className="text-sm text-muted pt-1">
              New to LogiFlow?{' '}
              <Link to="/register" className="text-signal font-medium no-underline hover:underline">
                Create a customer account
              </Link>
            </p>
          </form>

          {showDemoColumn && (
            <section aria-label="Try a demo login" className="border-t border-rule pt-4">
              <h2 className="text-xs font-semibold text-muted mb-2.5">Quick demo access</h2>
              <ul className="divide-y divide-rule border border-rule rounded-control overflow-hidden">
                {DEMO_ACCOUNTS.map((account) => (
                  <li
                    key={account.key}
                    className="px-3.5 py-2.5 flex flex-col md:flex-row md:items-center md:justify-between gap-2 bg-ground/50"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink">{account.role}</p>
                      <p className="text-xs text-muted">{account.description}</p>
                    </div>
                    <Button
                      variant="plain"
                      working={demoLoadingKey === account.key}
                      workingLabel="Signing in…"
                      disabled={busy}
                      onClick={() => {
                        void handleDemoLogin(account.key, account.email);
                      }}
                      className="w-full md:w-auto shrink-0 whitespace-nowrap text-sm"
                    >
                      {account.label}
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </section>
    </div>
  );
}
