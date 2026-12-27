import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { ApiError, apiFetch } from '../../api/client';
import type { ShipmentDetailResponse } from '../../api/types';
import { useAuth } from '../../auth/AuthProvider';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { Notice } from '../../components/Notice';
import { Skeleton } from '../../components/Skeleton';
import { Waybill } from '../../components/Waybill';
import { formatTrackingNumber } from '../../lib/format';

export function WaybillPage() {
  const { shipmentId } = useParams();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const keepButtonRef = useRef<HTMLButtonElement>(null);

  const initialNotice = (location.state as { notice?: string } | null)?.notice ?? null;
  const [notice, setNotice] = useState<{ tone: 'info' | 'danger' | 'success'; text: string } | null>(
    initialNotice ? { tone: 'success', text: initialNotice } : null,
  );
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const query = useQuery({
    queryKey: ['shipment', shipmentId],
    queryFn: () => apiFetch<ShipmentDetailResponse>(`/api/shipments/${shipmentId}`),
    enabled: Boolean(shipmentId),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });

  useEffect(() => {
    if (query.data) {
      document.title = `${formatTrackingNumber(query.data.shipment.trackingNumber)} | LogiFlow`;
    } else {
      document.title = 'Shipment waybill | LogiFlow';
    }
  }, [query.data]);

  useEffect(() => {
    if (cancelDialogOpen) {
      keepButtonRef.current?.focus();
    }
  }, [cancelDialogOpen]);

  if (query.isPending) {
    return (
      <div className="bg-paper border-2 border-ink p-6 space-y-4">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (query.isError) {
    const isNotFound = query.error instanceof ApiError && query.error.code === 'SHIPMENT_NOT_FOUND';
    const backPath =
      user?.role === 'ADMIN'
        ? '/admin/shipments'
        : user?.role === 'DRIVER'
          ? '/driver'
          : '/shipments';

    return (
      <Notice tone="danger">
        <p className="font-semibold">
          {isNotFound
            ? 'We could not find this shipment.'
            : 'Could not load this shipment right now.'}
        </p>
        <p className="mt-2">
          {isNotFound
            ? 'Check the tracking number, or go back to your shipments.'
            : query.error.message}
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          {!isNotFound && (
            <Button variant="plain" onClick={() => void query.refetch()}>
              Try again
            </Button>
          )}
          <Link
            to={backPath}
            className="inline-flex items-center justify-center min-h-(--size-tap) px-4 py-2 rounded-control border border-control bg-paper text-ink font-medium no-underline hover:bg-ground"
          >
            Go back to shipments
          </Link>
        </div>
      </Notice>
    );
  }

  const { shipment, trackingEvents } = query.data;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shipment.trackingNumber);
      setNotice({ tone: 'info', text: 'Tracking number copied.' });
    } catch {
      setNotice({
        tone: 'info',
        text: `Your browser blocked copying. The number is ${shipment.trackingNumber}.`,
      });
    }
  };

  const handleConfirmCancel = async () => {
    setCancelling(true);
    try {
      const updated = await apiFetch<ShipmentDetailResponse>(
        `/api/shipments/${shipment.id}/cancel`,
        { method: 'POST' },
      );
      queryClient.setQueryData(['shipment', shipmentId], updated);
      setCancelDialogOpen(false);
      setNotice({ tone: 'info', text: 'Shipment cancelled.' });
    } catch (err) {
      setCancelDialogOpen(false);
      if (err instanceof ApiError && err.code === 'INVALID_STATUS_TRANSITION') {
        setNotice({
          tone: 'danger',
          text: 'The driver has already collected this parcel, so it can no longer be cancelled.',
        });
        await query.refetch();
      } else {
        setNotice({
          tone: 'danger',
          text: err instanceof Error ? err.message : 'Could not cancel this shipment.',
        });
      }
    } finally {
      setCancelling(false);
    }
  };

  const isDriverActive =
    user?.role === 'DRIVER' &&
    ['ASSIGNED', 'PICKED_UP', 'IN_TRANSIT'].includes(shipment.status);

  return (
    <div className="flex flex-col gap-4">
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      <Waybill
        shipment={shipment}
        trackingEvents={trackingEvents}
        viewerRole={user?.role ?? 'CUSTOMER'}
        actions={
          <>
            <Button variant="plain" onClick={() => void handleCopy()}>
              Copy tracking number
            </Button>
            {user?.role !== 'DRIVER' && (
              <Button variant="plain" onClick={() => window.print()}>
                Print waybill
              </Button>
            )}
            {shipment.actions.canCancel && (
              <Button variant="danger" onClick={() => setCancelDialogOpen(true)}>
                Cancel shipment
              </Button>
            )}
            {shipment.actions.canAssign && (
              <Link
                to={`/admin/shipments?shipment=${shipment.id}`}
                className="inline-flex items-center justify-center min-h-(--size-tap) px-4 py-2 rounded-control bg-signal text-paper font-medium no-underline hover:bg-signal-press transition-colors"
              >
                {shipment.driver ? 'Change driver' : 'Assign a driver'}
              </Link>
            )}
            {isDriverActive && (
              <Link
                to="/driver"
                className="inline-flex items-center justify-center min-h-(--size-tap) px-4 py-2 rounded-control bg-signal text-paper font-medium no-underline hover:bg-signal-press transition-colors"
              >
                Go to current delivery
              </Link>
            )}
          </>
        }
        helpText={
          shipment.status === 'DELIVERED'
            ? 'This shipment is complete.'
            : shipment.status === 'CANCELLED'
              ? 'This shipment was cancelled before pickup.'
              : user?.role === 'CUSTOMER'
                ? shipment.status === 'BOOKED' || shipment.status === 'ASSIGNED'
                  ? 'You can cancel until the driver collects the parcel.'
                  : 'The parcel was collected, so it can no longer be cancelled.'
                : shipment.status === 'BOOKED' || shipment.status === 'ASSIGNED'
                  ? undefined
                  : 'The parcel was collected, so the driver can no longer be changed.'
        }
      />

      <Dialog
        open={cancelDialogOpen}
        titleId="cancel-shipment-title"
        title="Cancel this shipment?"
        onClose={() => setCancelDialogOpen(false)}
      >
        <p className="text-base text-ink">
          <span className="tabular-nums font-medium">
            {formatTrackingNumber(shipment.trackingNumber)}
          </span>{' '}
          to {shipment.receiver.name} will not be collected. This cannot be undone.
        </p>
        <div className="flex flex-wrap gap-3 mt-6">
          <Button
            variant="danger"
            working={cancelling}
            workingLabel="Cancelling…"
            onClick={() => void handleConfirmCancel()}
          >
            Cancel shipment
          </Button>
          <button
            ref={keepButtonRef}
            type="button"
            disabled={cancelling}
            onClick={() => setCancelDialogOpen(false)}
            className="inline-flex items-center justify-center min-h-(--size-tap) px-4 py-2 rounded-control border border-control bg-paper text-ink font-medium cursor-pointer hover:bg-ground"
          >
            Keep shipment
          </button>
        </div>
      </Dialog>
    </div>
  );
}
