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
    <div
      className={`mx-auto w-full ${showDemoColumn ? 'max-w-(--size-auth)' : 'max-w-(--size-auth-narrow)'} mt-2 lg:mt-8`}
    >
      <section className="bg-paper border border-rule rounded-card shadow-card overflow-hidden">
        <div className="bg-paper border-b border-rule px-6 py-5">
          <h1 className="text-2xl font-semibold text-ink">Sign in</h1>
          <p className="text-sm text-muted mt-1">Access your shipments, dispatch board, or deliveries.</p>
        </div>

        {(sessionMessage || formError) && (
          <div className="px-4 lg:px-6 pt-4 lg:pt-6 flex flex-col gap-3">
            {sessionMessage && <Notice tone="info">{sessionMessage}</Notice>}
            {formError && <Notice tone="danger">{formError}</Notice>}
          </div>
        )}

        <div className={showDemoColumn ? 'grid lg:grid-cols-2' : 'block'}>
          <form
            onSubmit={(event) => {
              void handleSubmit(event);
            }}
            noValidate
            className={`p-6 lg:p-8 flex flex-col gap-4 ${showDemoColumn ? 'border-b lg:border-b-0 lg:border-r border-rule' : ''}`}
          >
            <Field id="login-email" label="Email" error={fieldErrors.email}>
              <TextInput
                id="login-email"
                type="email"
                autoComplete="email"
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
              <TextInput
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                hasError={Boolean(fieldErrors.password)}
                disabled={busy}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (fieldErrors.password) {
                    setFieldErrors((prev) => ({ ...prev, password: undefined }));
                  }
                }}
              />
              <label className="mt-2 inline-flex items-center gap-2 text-sm text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={showPassword}
                  onChange={(event) => setShowPassword(event.target.checked)}
                  disabled={busy}
                />
                Show password
              </label>
            </Field>

            <Button
              type="submit"
              variant="main"
              working={submitting}
              workingLabel="Signing in…"
              disabled={busy}
              className="mt-2 w-full"
            >
              Sign in
            </Button>

            <p className="text-sm text-muted pt-1">
              New here?{' '}
              <Link to="/register" className="link-quiet">
                Register as a customer
              </Link>
            </p>
          </form>

          {showDemoColumn && (
            <section aria-label="Try a demo login" className="p-4 lg:p-8 flex flex-col justify-center">
              <h2 className="font-label text-xl font-semibold text-ink mb-3">Try a demo login</h2>
              <ul className="divide-y divide-rule border-t border-b border-rule">
                {DEMO_ACCOUNTS.map((account) => (
                  <li
                    key={account.key}
                    className="py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-ink">{account.role}</p>
                      <p className="text-sm text-muted">{account.description}</p>
                    </div>
                    <Button
                      variant="plain"
                      working={demoLoadingKey === account.key}
                      workingLabel="Signing in…"
                      disabled={busy}
                      onClick={() => {
                        void handleDemoLogin(account.key, account.email);
                      }}
                      className="w-full md:w-auto shrink-0 whitespace-nowrap"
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
