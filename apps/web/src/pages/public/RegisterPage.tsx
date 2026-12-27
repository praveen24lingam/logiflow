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
    <div className="mx-auto w-full max-w-(--size-auth) mt-2 lg:mt-8">
      <section className="bg-paper border-2 border-ink">
        <div className="bg-signal border-b-2 border-ink px-6 py-4">
          <h1 className="font-label text-3xl font-semibold text-ink">Register</h1>
        </div>

        {formError && (
          <div className="px-6 pt-6">
            <Notice tone="danger">{formError}</Notice>
          </div>
        )}

        <div className="grid lg:grid-cols-2">
          <form
            onSubmit={(event) => {
              void handleSubmit(event);
            }}
            noValidate
            className="p-6 flex flex-col gap-4 border-b lg:border-b-0 lg:border-r border-ink"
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
              <Link to="/login" className="link-quiet">
                Sign in
              </Link>
            </p>
          </form>

          <aside className="p-6 flex flex-col gap-4">
            <h2 className="font-label text-xl font-semibold text-ink">Customer account</h2>
            <p className="text-base text-ink">
              With a customer account you can book parcels, track each step on a waybill, and
              cancel before pickup.
            </p>
            {DEMO_MODE && (
              <Notice tone="info">
                This is a public demo. Anyone who uses the demo admin login can see what you enter.
                Use made-up details.
              </Notice>
            )}
          </aside>
        </div>
      </section>
    </div>
  );
}
