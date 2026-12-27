import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { ApiError, apiFetch } from '../../api/client';
import type { ApiErrorDetail, ShipmentDetailResponse } from '../../api/types';
import { useAuth } from '../../auth/AuthProvider';
import { Button } from '../../components/Button';
import { Field } from '../../components/Field';
import { Notice } from '../../components/Notice';
import { Select } from '../../components/Select';
import { TextInput } from '../../components/TextInput';
import { INDIAN_STATES, previewExpectedDeliveryDate } from '../../lib/format';

const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true';
const DRAFT_STORAGE_KEY = 'logiflow:booking-draft';
const IDEM_STORAGE_KEY = 'logiflow:booking-idempotency-key';

interface AddressFields {
  name: string;
  phone: string;
  addressLine: string;
  city: string;
  state: string;
  pincode: string;
}

interface BookingDraft {
  sender: AddressFields;
  receiver: AddressFields;
  description: string;
  weightKg: string;
}

function getOrCreateKey(): string {
  const existing = sessionStorage.getItem(IDEM_STORAGE_KEY);
  if (existing) return existing;
  const fresh = crypto.randomUUID();
  sessionStorage.setItem(IDEM_STORAGE_KEY, fresh);
  return fresh;
}

function emptyDraft(userName: string, userPhone: string): BookingDraft {
  return {
    sender: {
      name: userName,
      phone: userPhone,
      addressLine: '',
      city: '',
      state: '',
      pincode: '',
    },
    receiver: {
      name: '',
      phone: '',
      addressLine: '',
      city: '',
      state: '',
      pincode: '',
    },
    description: '',
    weightKg: '',
  };
}

function loadDraft(userName: string, userPhone: string): BookingDraft {
  try {
    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as BookingDraft;
    }
  } catch {
    // Ignore corrupted draft.
  }
  return emptyDraft(userName, userPhone);
}

export function BookShipmentPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [draft, setDraft] = useState<BookingDraft>(() =>
    loadDraft(user?.name ?? '', user?.phone ?? ''),
  );
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => getOrCreateKey());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    document.title = 'Book a shipment | LogiFlow';
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Ignore storage quota issues.
    }
  }, [draft]);

  const rotateKeyAfterFailure = () => {
    const next = crypto.randomUUID();
    sessionStorage.setItem(IDEM_STORAGE_KEY, next);
    setIdempotencyKey(next);
  };

  const updateAddress = (
    side: 'sender' | 'receiver',
    field: keyof AddressFields,
    value: string,
  ) => {
    if (formError && !submitting) {
      rotateKeyAfterFailure();
      setFormError(null);
    }
    setDraft((prev) => ({
      ...prev,
      [side]: { ...prev[side], [field]: value },
    }));
    const key = `${side}.${field}`;
    if (errors[key]) {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
    }
  };

  const validateDraft = (data: BookingDraft): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const side of ['sender', 'receiver'] as const) {
      const addr = data[side];
      if (addr.name.trim().length < 2) out[`${side}.name`] = 'Enter a name with at least 2 characters.';
      if (!/^[5-9][0-9]{9}$/.test(addr.phone.trim())) {
        out[`${side}.phone`] = 'Enter a 10-digit phone number starting with 5 to 9.';
      }
      if (addr.addressLine.trim().length < 5) {
        out[`${side}.addressLine`] = 'Enter an address with at least 5 characters.';
      }
      if (addr.city.trim().length < 2) out[`${side}.city`] = 'Enter a city name.';
      if (!addr.state) out[`${side}.state`] = 'Choose a state.';
      if (!/^[1-9][0-9]{5}$/.test(addr.pincode.trim())) {
        out[`${side}.pincode`] = 'Enter a 6-digit PIN code.';
      }
    }

    if (data.description.trim().length < 2) {
      out['parcel.description'] = 'Describe what is inside the parcel.';
    }
    const kg = Number.parseFloat(data.weightKg);
    if (!Number.isFinite(kg) || kg < 0.001 || kg > 50) {
      out['parcel.weightGrams'] = 'Enter a weight between 0.001 and 50 kg.';
    }
    return out;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const nextErrors = validateDraft(draft);
    setErrors(nextErrors);
    const errorKeys = Object.keys(nextErrors);
    if (errorKeys.length > 0) {
      const firstId = `book-${errorKeys[0]?.replace('.', '-')}`;
      document.getElementById(firstId)?.focus();
      return;
    }

    const weightGrams = Math.round(Number.parseFloat(draft.weightKg) * 1000);
    setSubmitting(true);

    try {
      const result = await apiFetch<ShipmentDetailResponse>('/api/shipments', {
        method: 'POST',
        headers: {
          'Idempotency-Key': idempotencyKey,
        },
        body: {
          sender: {
            name: draft.sender.name.trim(),
            phone: draft.sender.phone.trim(),
            addressLine: draft.sender.addressLine.trim(),
            city: draft.sender.city.trim(),
            state: draft.sender.state,
            pincode: draft.sender.pincode.trim(),
          },
          receiver: {
            name: draft.receiver.name.trim(),
            phone: draft.receiver.phone.trim(),
            addressLine: draft.receiver.addressLine.trim(),
            city: draft.receiver.city.trim(),
            state: draft.receiver.state,
            pincode: draft.receiver.pincode.trim(),
          },
          parcel: {
            description: draft.description.trim(),
            weightGrams,
          },
        },
      });

      sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      sessionStorage.removeItem(IDEM_STORAGE_KEY);
      navigate(`/shipments/${result.shipment.id}`, {
        replace: true,
        state: { notice: 'Shipment booked.' },
      });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'VALIDATION_ERROR' && Array.isArray(err.details)) {
          const serverErrors: Record<string, string> = {};
          for (const detail of err.details as ApiErrorDetail[]) {
            serverErrors[detail.field] = detail.message;
          }
          setErrors(serverErrors);
        } else if (err.code === 'NETWORK_ERROR' || err.code === 'SERVER_WAKING') {
          setFormError(
            'We could not confirm the booking. Press the button again. You will not get a second shipment.',
          );
        } else {
          setFormError(err.message);
        }
      } else {
        setFormError(
          'We could not confirm the booking. Press the button again. You will not get a second shipment.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const expectedPreview = previewExpectedDeliveryDate(
    draft.sender.pincode.trim(),
    draft.receiver.pincode.trim(),
  );
  const errorCount = Object.keys(errors).length;

  return (
    <div className="w-full max-w-(--size-form) mx-auto flex flex-col gap-5">
      {DEMO_MODE && (
        <Notice tone="info" className="max-w-none w-full">
          This is a public demo. Anyone who uses the demo admin login can see what you enter. Use
          made-up details.
        </Notice>
      )}

      <form
        onSubmit={(event) => {
          void handleSubmit(event);
        }}
        noValidate
        className="bg-paper border border-rule rounded-card shadow-card overflow-hidden flex flex-col"
      >
        <div className="bg-paper text-ink px-6 py-5 border-b border-rule flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-2xl font-semibold text-ink">Book a shipment</h1>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-pill bg-signal-tint text-signal text-xs font-semibold">
            New waybill
          </span>
        </div>

        <div className="grid lg:grid-cols-2 border-b border-rule">
          <fieldset className="p-5 lg:p-6 flex flex-col gap-4 border-b lg:border-b-0 lg:border-r border-rule min-w-0">
            <legend className="sr-only">Sender details (From)</legend>
            <h2 className="font-label text-xl font-semibold text-ink pb-2 border-b border-rule">
              From
            </h2>

            <Field id="book-sender-name" label="Name" error={errors['sender.name']}>
              <TextInput
                id="book-sender-name"
                autoComplete="name"
                value={draft.sender.name}
                hasError={Boolean(errors['sender.name'])}
                disabled={submitting}
                onChange={(e) => updateAddress('sender', 'name', e.target.value)}
              />
            </Field>

            <Field id="book-sender-phone" label="Phone" error={errors['sender.phone']}>
              <TextInput
                id="book-sender-phone"
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                value={draft.sender.phone}
                hasError={Boolean(errors['sender.phone'])}
                disabled={submitting}
                onChange={(e) => updateAddress('sender', 'phone', e.target.value)}
              />
            </Field>

            <Field
              id="book-sender-addressLine"
              label="Address"
              error={errors['sender.addressLine']}
            >
              <TextInput
                id="book-sender-addressLine"
                autoComplete="street-address"
                value={draft.sender.addressLine}
                hasError={Boolean(errors['sender.addressLine'])}
                disabled={submitting}
                onChange={(e) => updateAddress('sender', 'addressLine', e.target.value)}
              />
            </Field>

            <Field id="book-sender-city" label="City" error={errors['sender.city']}>
              <TextInput
                id="book-sender-city"
                autoComplete="address-level2"
                value={draft.sender.city}
                hasError={Boolean(errors['sender.city'])}
                disabled={submitting}
                onChange={(e) => updateAddress('sender', 'city', e.target.value)}
              />
            </Field>

            <Field id="book-sender-state" label="State" error={errors['sender.state']}>
              <Select
                id="book-sender-state"
                value={draft.sender.state}
                hasError={Boolean(errors['sender.state'])}
                disabled={submitting}
                onChange={(e) => updateAddress('sender', 'state', e.target.value)}
              >
                <option value="">Choose state</option>
                {INDIAN_STATES.map((state) => (
                  <option key={state} value={state}>
                    {state}
                  </option>
                ))}
              </Select>
            </Field>

            <Field id="book-sender-pincode" label="PIN code" error={errors['sender.pincode']}>
              <TextInput
                id="book-sender-pincode"
                inputMode="numeric"
                autoComplete="postal-code"
                maxLength={6}
                value={draft.sender.pincode}
                hasError={Boolean(errors['sender.pincode'])}
                disabled={submitting}
                onChange={(e) => updateAddress('sender', 'pincode', e.target.value)}
              />
            </Field>
          </fieldset>

          <fieldset className="p-4 lg:p-6 flex flex-col gap-4 min-w-0">
            <legend className="sr-only">Receiver details (To)</legend>
            <h2 className="font-label text-xl font-semibold text-ink pb-2 border-b border-rule">
              To
            </h2>

            <Field id="book-receiver-name" label="Name" error={errors['receiver.name']}>
              <TextInput
                id="book-receiver-name"
                value={draft.receiver.name}
                hasError={Boolean(errors['receiver.name'])}
                disabled={submitting}
                onChange={(e) => updateAddress('receiver', 'name', e.target.value)}
              />
            </Field>

            <Field id="book-receiver-phone" label="Phone" error={errors['receiver.phone']}>
              <TextInput
                id="book-receiver-phone"
                type="tel"
                inputMode="numeric"
                value={draft.receiver.phone}
                hasError={Boolean(errors['receiver.phone'])}
                disabled={submitting}
                onChange={(e) => updateAddress('receiver', 'phone', e.target.value)}
              />
            </Field>

            <Field
              id="book-receiver-addressLine"
              label="Address"
              error={errors['receiver.addressLine']}
            >
              <TextInput
                id="book-receiver-addressLine"
                value={draft.receiver.addressLine}
                hasError={Boolean(errors['receiver.addressLine'])}
                disabled={submitting}
                onChange={(e) => updateAddress('receiver', 'addressLine', e.target.value)}
              />
            </Field>

            <Field id="book-receiver-city" label="City" error={errors['receiver.city']}>
              <TextInput
                id="book-receiver-city"
                value={draft.receiver.city}
                hasError={Boolean(errors['receiver.city'])}
                disabled={submitting}
                onChange={(e) => updateAddress('receiver', 'city', e.target.value)}
              />
            </Field>

            <Field id="book-receiver-state" label="State" error={errors['receiver.state']}>
              <Select
                id="book-receiver-state"
                value={draft.receiver.state}
                hasError={Boolean(errors['receiver.state'])}
                disabled={submitting}
                onChange={(e) => updateAddress('receiver', 'state', e.target.value)}
              >
                <option value="">Choose state</option>
                {INDIAN_STATES.map((state) => (
                  <option key={state} value={state}>
                    {state}
                  </option>
                ))}
              </Select>
            </Field>

            <Field id="book-receiver-pincode" label="PIN code" error={errors['receiver.pincode']}>
              <TextInput
                id="book-receiver-pincode"
                inputMode="numeric"
                maxLength={6}
                value={draft.receiver.pincode}
                hasError={Boolean(errors['receiver.pincode'])}
                disabled={submitting}
                onChange={(e) => updateAddress('receiver', 'pincode', e.target.value)}
              />
            </Field>
          </fieldset>
        </div>

        <fieldset className="p-5 lg:p-6 border-b border-rule grid lg:grid-cols-2 gap-4 min-w-0">
          <legend className="sr-only">Parcel details</legend>
          <h2 className="font-label text-xl font-semibold text-ink pb-2 border-b border-rule lg:col-span-2">
            Parcel
          </h2>

          <Field
            id="book-parcel-description"
            label="Contents"
            error={errors['parcel.description']}
          >
            <TextInput
              id="book-parcel-description"
              value={draft.description}
              hasError={Boolean(errors['parcel.description'])}
              disabled={submitting}
              onChange={(e) => {
                setDraft((prev) => ({ ...prev, description: e.target.value }));
                if (errors['parcel.description']) {
                  setErrors((prev) => {
                    const copy = { ...prev };
                    delete copy['parcel.description'];
                    return copy;
                  });
                }
              }}
            />
          </Field>

          <Field
            id="book-parcel-weightGrams"
            label="Weight (kg)"
            help="0.001 to 50 kg"
            error={errors['parcel.weightGrams']}
          >
            <TextInput
              id="book-parcel-weightGrams"
              inputMode="decimal"
              value={draft.weightKg}
              hasError={Boolean(errors['parcel.weightGrams'])}
              disabled={submitting}
              onChange={(e) => {
                setDraft((prev) => ({ ...prev, weightKg: e.target.value }));
                if (errors['parcel.weightGrams']) {
                  setErrors((prev) => {
                    const copy = { ...prev };
                    delete copy['parcel.weightGrams'];
                    return copy;
                  });
                }
              }}
            />
          </Field>
        </fieldset>

        <div className="p-4 lg:p-6 bg-ground/40 flex flex-col items-start gap-4">
          {expectedPreview && (
            <p className="text-sm font-medium text-ink tabular-nums">
              Expected delivery: {expectedPreview}
            </p>
          )}

          {errorCount > 0 && (
            <Notice tone="danger">
              {errorCount === 1
                ? '1 field needs your attention.'
                : `${errorCount} fields need your attention.`}
            </Notice>
          )}

          {formError && <Notice tone="danger">{formError}</Notice>}

          <Button
            type="submit"
            variant="main"
            working={submitting}
            workingLabel="Booking shipment…"
          >
            Book shipment
          </Button>
          <p className="text-sm text-muted">
            You can cancel until the driver collects the parcel.
          </p>
        </div>
      </form>
    </div>
  );
}
