import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { ApiError, apiFetch } from '../../api/client';
import type { ApiErrorDetail, AuthResponse } from '../../api/types';
import { homePathForRole, useAuth } from '../../auth/AuthProvider';
import { Button } from '../../components/Button';
import { Field } from '../../components/Field';
import { Notice } from '../../components/Notice';
import { TextInput } from '../../components/TextInput';

const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true';

type FormFields = {
  name: string;
  email: string;
  phone: string;
  password: string;
};

type FieldErrors = Partial<Record<keyof FormFields, string>>;

export function RegisterPage() {
  const { user, setSession } = useAuth();
  const navigate = useNavigate();

  const [values, setValues] = useState<FormFields>({
    name: '',
    email: '',
    phone: '',
    password: '',
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [emailTaken, setEmailTaken] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    document.title = 'Register | LogiFlow';
  }, []);

  if (user) {
    return <Navigate to={homePathForRole(user.role)} replace />;
  }

  const validateClient = (next: FormFields): FieldErrors => {
    const out: FieldErrors = {};
    if (next.name.trim().length < 2) {
      out.name = 'Enter a name with at least 2 characters.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next.email.trim())) {
      out.email = 'Enter a valid email address.';
    }
    if (!/^[5-9][0-9]{9}$/.test(next.phone.trim())) {
      out.phone = 'Enter a 10-digit phone number starting with 5 to 9.';
    }
    if (next.password.length < 10) {
      out.password = 'Password must be at least 10 characters.';
    } else if (next.password.length > 72) {
      out.password = 'Password must be 72 characters or fewer.';
    }
    return out;
  };

  const updateField = (field: keyof FormFields, value: string) => {
    const next = { ...values, [field]: value };
    setValues(next);
    if (field === 'email') setEmailTaken(false);
    if (errors[field]) {
      const checked = validateClient(next);
      setErrors((prev) => ({ ...prev, [field]: checked[field] }));
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setEmailTaken(false);

    const nextErrors = validateClient(values);
    setErrors(nextErrors);

    const firstInvalid = (['name', 'email', 'phone', 'password'] as const).find(
      (key) => nextErrors[key],
    );
    if (firstInvalid) {
      document.getElementById(`register-${firstInvalid}`)?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiFetch<AuthResponse>('/api/auth/register', {
        method: 'POST',
        skipAuth: true,
        body: {
          name: values.name.trim(),
          email: values.email.trim(),
          phone: values.phone.trim(),
          password: values.password,
        },
      });
      setSession(data);
      navigate('/shipments', { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'EMAIL_TAKEN') {
          setEmailTaken(true);
          setErrors({ email: 'An account with this email exists.' });
          document.getElementById('register-email')?.focus();
        } else if (err.code === 'VALIDATION_ERROR' && Array.isArray(err.details)) {
          const serverErrors: FieldErrors = {};
          for (const detail of err.details as ApiErrorDetail[]) {
            if (
              detail.field === 'name' ||
              detail.field === 'email' ||
              detail.field === 'phone' ||
              detail.field === 'password'
            ) {
              serverErrors[detail.field] = detail.message;
            }
          }
          setErrors(serverErrors);
        } else {
          setFormError(err.message);
        }
      } else {
        setFormError('Could not create your account right now. Try again in a moment.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-(--size-auth) mt-2 lg:mt-6">
      <section className="bg-paper border border-rule rounded-card shadow-card overflow-hidden grid lg:grid-cols-12">
        <aside className="relative lg:col-span-5 bg-navy text-paper overflow-hidden flex">
          <img
            src="/images/auth-warehouse.jpg"
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          <div className="auth-scrim relative p-6 lg:p-10 flex flex-col justify-between gap-8 w-full">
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
                  Create your customer account.
                </h2>
                <p className="text-sm text-paper/85">
                  Book parcels in seconds, download scannable barcode waybills, and track every step
                  from pickup to delivery.
                </p>
              </div>
            </div>

            <ul className="flex flex-col gap-3 border-t border-paper/20 pt-5 text-xs text-paper/90">
              <li className="flex items-center gap-2.5">
                <span className="w-1.5 h-1.5 rounded-pill bg-signal shrink-0" aria-hidden="true" />
                <span>Book parcels with sender, receiver &amp; weight details</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="w-1.5 h-1.5 rounded-pill bg-signal shrink-0" aria-hidden="true" />
                <span>Follow live status updates on a printable waybill</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="w-1.5 h-1.5 rounded-pill bg-signal shrink-0" aria-hidden="true" />
                <span>Cancel anytime before the driver collects the parcel</span>
              </li>
            </ul>
          </div>
        </aside>

        <div className="lg:col-span-7 p-6 lg:p-10 flex flex-col justify-center gap-5">
          <div>
            <h1 className="text-2xl font-semibold text-ink tracking-tight">Register</h1>
            <p className="text-sm text-muted mt-1">
              Get started with your LogiFlow customer account.
            </p>
          </div>

          {formError && <Notice tone="danger" className="max-w-none">{formError}</Notice>}

          <form
            onSubmit={(event) => {
              void handleSubmit(event);
            }}
            noValidate
            className="flex flex-col gap-4"
          >
            <Field id="register-name" label="Full name" error={errors.name}>
              <TextInput
                id="register-name"
                type="text"
                autoComplete="name"
                value={values.name}
                hasError={Boolean(errors.name)}
                disabled={submitting}
                onChange={(event) => updateField('name', event.target.value)}
              />
            </Field>

            <Field
              id="register-email"
              label="Email"
              error={emailTaken ? undefined : errors.email}
            >
              <TextInput
                id="register-email"
                type="email"
                autoComplete="email"
                value={values.email}
                hasError={Boolean(errors.email)}
                disabled={submitting}
                onChange={(event) => updateField('email', event.target.value)}
              />
              {emailTaken && (
                <p role="alert" className="text-sm font-medium text-danger mt-1">
                  <span className="sr-only">Error: </span>
                  An account with this email exists.{' '}
                  <Link to="/login" className="link-quiet text-danger">
                    Sign in instead.
                  </Link>
                </p>
              )}
            </Field>

            <Field id="register-phone" label="Phone number" error={errors.phone}>
              <TextInput
                id="register-phone"
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                value={values.phone}
                hasError={Boolean(errors.phone)}
                disabled={submitting}
                onChange={(event) => updateField('phone', event.target.value)}
              />
            </Field>

            <Field
              id="register-password"
              label="Password"
              help="10 characters or more"
              error={errors.password}
            >
              <TextInput
                id="register-password"
                type="password"
                autoComplete="new-password"
                value={values.password}
                hasError={Boolean(errors.password)}
                disabled={submitting}
                onChange={(event) => updateField('password', event.target.value)}
              />
            </Field>

            <Button
              type="submit"
              variant="main"
              working={submitting}
              workingLabel="Creating account…"
              className="mt-2 w-full"
            >
              Create account
            </Button>

            <p className="text-sm text-muted pt-1">
              Already have an account?{' '}
              <Link to="/login" className="text-signal font-medium no-underline hover:underline">
                Sign in
              </Link>
            </p>
          </form>

          {DEMO_MODE && (
            <Notice tone="info" className="max-w-none">
              This is a public demo. Anyone who uses the demo admin login can see what you enter.
              Use made-up details.
            </Notice>
          )}
        </div>
      </section>
    </div>
  );
}
