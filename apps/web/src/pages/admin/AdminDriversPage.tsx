import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { ApiError, apiFetch } from '../../api/client';
import type { ApiErrorDetail, DriverListItem, PaginatedResponse, VehicleType } from '../../api/types';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { Field } from '../../components/Field';
import { Notice } from '../../components/Notice';
import { Select } from '../../components/Select';
import { SidePanel } from '../../components/SidePanel';
import { Skeleton } from '../../components/Skeleton';
import { StatusTag } from '../../components/StatusTag';
import { TextInput } from '../../components/TextInput';
import { TrackingNumber } from '../../components/TrackingNumber';
import { formatPhone } from '../../lib/format';

interface DriverFormValues {
  name: string;
  email: string;
  phone: string;
  vehicleType: VehicleType;
  vehicleNumber: string;
  password: string;
}

const EMPTY_FORM: DriverFormValues = {
  name: '',
  email: '',
  phone: '',
  vehicleType: 'BIKE',
  vehicleNumber: '',
  password: '',
};

export function AdminDriversPage() {
  const queryClient = useQueryClient();
  const [panelOpen, setPanelOpen] = useState(false);
  const [values, setValues] = useState<DriverFormValues>(EMPTY_FORM);
  const [errors, setErrors] = useState<Partial<Record<keyof DriverFormValues, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    document.title = 'Drivers | LogiFlow';
  }, []);

  const driversQuery = useQuery({
    queryKey: ['drivers', 'all'],
    queryFn: () => apiFetch<PaginatedResponse<DriverListItem>>('/api/drivers?limit=100'),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setNotice(null);
    setErrors({});

    setSaving(true);
    try {
      await apiFetch<{ driver: DriverListItem }>('/api/drivers', {
        method: 'POST',
        body: {
          name: values.name.trim(),
          email: values.email.trim(),
          phone: values.phone.trim(),
          vehicleType: values.vehicleType,
          vehicleNumber: values.vehicleNumber.trim().toUpperCase(),
          password: values.password,
        },
      });
      setValues(EMPTY_FORM);
      setPanelOpen(false);
      setNotice('Driver added.');
      await queryClient.invalidateQueries({ queryKey: ['drivers'] });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'EMAIL_TAKEN') {
          setErrors({ email: 'Another account uses this email.' });
        } else if (err.code === 'VALIDATION_ERROR' && Array.isArray(err.details)) {
          const serverErrors: Partial<Record<keyof DriverFormValues, string>> = {};
          for (const detail of err.details as ApiErrorDetail[]) {
            const key = detail.field as keyof DriverFormValues;
            serverErrors[key] = detail.message;
          }
          setErrors(serverErrors);
        } else {
          setFormError(err.message);
        }
      } else {
        setFormError('Could not add driver right now. Try again.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-label text-2xl font-semibold text-ink">Drivers</h1>
        <Button
          variant={panelOpen ? 'plain' : 'main'}
          onClick={() => {
            setPanelOpen(true);
            setNotice(null);
          }}
        >
          Add driver
        </Button>
      </div>

      {notice && <Notice tone="success">{notice}</Notice>}

      {driversQuery.isPending && (
        <div className="bg-paper border border-rule p-4 space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      )}

      {driversQuery.isError && (
        <Notice tone="danger">
          <p className="font-semibold">Could not load drivers.</p>
          <p className="mt-2">{driversQuery.error.message}</p>
        </Notice>
      )}

      {driversQuery.isSuccess && driversQuery.data.items.length === 0 && (
        <EmptyState message="No drivers yet. Add a driver to start assigning shipments." />
      )}

      {driversQuery.isSuccess && driversQuery.data.items.length > 0 && (
        <>
          <div className="hidden lg:block bg-paper border border-rule rounded-card shadow-card overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b-2 border-ink text-left">
                  <th className="py-2 px-4 text-xs font-medium text-muted">Name</th>
                  <th className="py-2 px-4 text-xs font-medium text-muted">Phone</th>
                  <th className="py-2 px-4 text-xs font-medium text-muted">Vehicle type</th>
                  <th className="py-2 px-4 text-xs font-medium text-muted">Vehicle number</th>
                  <th className="py-2 px-4 text-xs font-medium text-muted">Availability</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {driversQuery.data.items.map((driver) => (
                  <tr key={driver.id} className="h-(--size-row) hover:bg-ground/60">
                    <td className="px-4 py-2 font-medium whitespace-nowrap">{driver.name}</td>
                    <td className="px-4 py-2 tabular-nums whitespace-nowrap">{formatPhone(driver.phone)}</td>
                    <td className="px-4 py-2 whitespace-nowrap">{driver.vehicleType === 'BIKE' ? 'Bike' : 'Van'}</td>
                    <td className="px-4 py-2 tabular-nums whitespace-nowrap">{driver.vehicleNumber}</td>
                    <td className="px-4 py-2 whitespace-nowrap">
                      {driver.activeShipment ? (
                        <div className="flex items-center gap-2">
                          <Link
                            to={`/admin/shipments?shipment=${driver.activeShipment.id}`}
                            className="link-quiet"
                          >
                            <TrackingNumber value={driver.activeShipment.trackingNumber} />
                          </Link>
                          <StatusTag status={driver.activeShipment.status} />
                        </div>
                      ) : (
                        <span className="text-ink font-medium">Free</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="lg:hidden bg-paper border border-rule rounded-card shadow-card divide-y divide-rule overflow-hidden">
            {driversQuery.data.items.map((driver) => (
              <li key={driver.id} className="p-4">
                <p className="font-medium text-ink">
                  {driver.name} ·{' '}
                  <span className="font-normal text-muted tabular-nums">
                    {driver.vehicleNumber}
                  </span>
                </p>
                <p className="text-sm text-muted mt-1">
                  {driver.activeShipment ? (
                    <Link
                      to={`/admin/shipments?shipment=${driver.activeShipment.id}`}
                      className="link-quiet"
                    >
                      <TrackingNumber value={driver.activeShipment.trackingNumber} />
                    </Link>
                  ) : (
                    'Free'
                  )}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}

      <SidePanel open={panelOpen} title="Add driver" onClose={() => setPanelOpen(false)}>
        {formError && <Notice tone="danger">{formError}</Notice>}

        <form
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
          noValidate
          className="flex flex-col gap-4"
        >
          <Field id="driver-name" label="Name" error={errors.name}>
            <TextInput
              id="driver-name"
              value={values.name}
              hasError={Boolean(errors.name)}
              disabled={saving}
              onChange={(e) => setValues((prev) => ({ ...prev, name: e.target.value }))}
            />
          </Field>

          <Field id="driver-email" label="Email" error={errors.email}>
            <TextInput
              id="driver-email"
              type="email"
              value={values.email}
              hasError={Boolean(errors.email)}
              disabled={saving}
              onChange={(e) => setValues((prev) => ({ ...prev, email: e.target.value }))}
            />
          </Field>

          <Field id="driver-phone" label="Phone" error={errors.phone}>
            <TextInput
              id="driver-phone"
              type="tel"
              inputMode="numeric"
              value={values.phone}
              hasError={Boolean(errors.phone)}
              disabled={saving}
              onChange={(e) => setValues((prev) => ({ ...prev, phone: e.target.value }))}
            />
          </Field>

          <Field id="driver-vehicleType" label="Vehicle type" error={errors.vehicleType}>
            <Select
              id="driver-vehicleType"
              value={values.vehicleType}
              disabled={saving}
              onChange={(e) =>
                setValues((prev) => ({ ...prev, vehicleType: e.target.value as VehicleType }))
              }
            >
              <option value="BIKE">Bike</option>
              <option value="VAN">Van</option>
            </Select>
          </Field>

          <Field id="driver-vehicleNumber" label="Vehicle number" error={errors.vehicleNumber}>
            <TextInput
              id="driver-vehicleNumber"
              value={values.vehicleNumber}
              hasError={Boolean(errors.vehicleNumber)}
              disabled={saving}
              onChange={(e) => setValues((prev) => ({ ...prev, vehicleNumber: e.target.value }))}
            />
          </Field>

          <Field
            id="driver-password"
            label="First password"
            help="Give this password to the driver yourself. It is not sent by email."
            error={errors.password}
          >
            <TextInput
              id="driver-password"
              type="password"
              value={values.password}
              hasError={Boolean(errors.password)}
              disabled={saving}
              onChange={(e) => setValues((prev) => ({ ...prev, password: e.target.value }))}
            />
          </Field>

          <Button type="submit" variant="main" working={saving} workingLabel="Saving driver…">
            Save driver
          </Button>
        </form>
      </SidePanel>
    </div>
  );
}
