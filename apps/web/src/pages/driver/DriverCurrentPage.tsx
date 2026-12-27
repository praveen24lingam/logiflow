import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ApiError, apiFetch } from '../../api/client';
import type { ShipmentDetailResponse } from '../../api/types';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { Notice } from '../../components/Notice';
import { Skeleton } from '../../components/Skeleton';
import { StatusBlock } from '../../components/StatusBlock';
import { TrackingNumber } from '../../components/TrackingNumber';
import { formatPhone, formatWeightKg } from '../../lib/format';

type CurrentResponse = ShipmentDetailResponse | { shipment: null; trackingEvents: [] };

const STEP_COPY: Record<
  'PICKED_UP' | 'IN_TRANSIT' | 'DELIVERED',
  { heading: string; button: string; confirm: string }
> = {
  PICKED_UP: {
    heading: 'Collect from',
    button: 'Mark as picked up',
    confirm: 'Confirm: picked up',
  },
  IN_TRANSIT: {
    heading: 'Deliver to',
    button: 'Start delivery',
    confirm: 'Confirm: in transit',
  },
  DELIVERED: {
    heading: 'Deliver to',
    button: 'Mark as delivered',
    confirm: 'Confirm: delivered',
  },
};

export function DriverCurrentPage() {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{
    tone: 'info' | 'danger' | 'success';
    text: string;
  } | null>(null);

  useEffect(() => {
    document.title = 'Current delivery | LogiFlow';
  }, []);

  const query = useQuery({
    queryKey: ['shipment', 'current'],
    queryFn: () => apiFetch<CurrentResponse>('/api/shipments/current'),
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
  });

  const handleConfirm = async (
    shipmentId: string,
    nextStatus: 'PICKED_UP' | 'IN_TRANSIT' | 'DELIVERED',
  ) => {
    setSaving(true);
    setNotice(null);
    try {
      const updated = await apiFetch<ShipmentDetailResponse>(
        `/api/shipments/${shipmentId}/status`,
        {
          method: 'POST',
          body: { status: nextStatus },
        },
      );
      setConfirming(false);
      if (nextStatus === 'DELIVERED') {
        setNotice({
          tone: 'success',
          text: 'Delivered. You are free for the next shipment.',
        });
        queryClient.setQueryData(['shipment', 'current'], {
          shipment: null,
          trackingEvents: [],
        });
      } else {
        queryClient.setQueryData(['shipment', 'current'], updated);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'SHIPMENT_NOT_FOUND') {
          setNotice({ tone: 'danger', text: 'This shipment was given to another driver.' });
          setConfirming(false);
          await query.refetch();
        } else if (err.code === 'INVALID_STATUS_TRANSITION') {
          const details = err.details as { status?: string } | null;
          setNotice({
            tone: 'danger',
            text:
              details?.status === 'CANCELLED'
                ? 'This shipment was cancelled by the customer.'
                : 'The status changed in the meantime.',
          });
          setConfirming(false);
          await query.refetch();
        } else {
          setNotice({
            tone: 'danger',
            text: 'Not saved yet. Check your connection and press the button again.',
          });
        }
      } else {
        setNotice({
          tone: 'danger',
          text: 'Not saved yet. Check your connection and press the button again.',
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const shipment = query.data?.shipment ?? null;
  const nextStatus = shipment?.actions.nextStatus ?? null;
  const copy = nextStatus ? STEP_COPY[nextStatus] : null;
  const stopAddress =
    shipment?.status === 'ASSIGNED' ? shipment.sender : shipment?.receiver ?? null;

  return (
    <div className="max-w-md mx-auto flex flex-col gap-4 pb-36 lg:pb-8">
      <h1 className="font-label text-2xl font-semibold text-ink sr-only">Current delivery</h1>

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      {query.isPending && (
        <div className="bg-paper border border-ink p-4 space-y-3">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-12 w-36" />
          <Skeleton className="h-24 w-full" />
        </div>
      )}

      {query.isError && (
        <Notice tone="danger">
          <p className="font-semibold">Could not load your current delivery.</p>
          <p className="mt-2">{query.error.message}</p>
          <Button variant="plain" className="mt-4" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </Notice>
      )}

      {query.isSuccess && !shipment && (
        <EmptyState message="No delivery right now. This screen updates by itself when dispatch assigns one." />
      )}

      {shipment && stopAddress && copy && nextStatus && (
        <>
          <article className="bg-paper border-2 border-ink flex flex-col">
            <div className="bg-ink text-paper px-4 py-3 border-b border-rule">
              <p className="font-label text-xl font-semibold">
                <TrackingNumber value={shipment.trackingNumber} />
              </p>
            </div>
            <StatusBlock status={shipment.status} />

            <div className="p-4 flex flex-col gap-4">
              <div className="border-b border-ink pb-4 flex flex-col gap-1">
                <p className="font-label text-sm font-medium text-muted">{copy.heading}</p>
                <p className="font-label text-3xl font-semibold text-ink">{stopAddress.city}</p>
                <p className="text-lg font-medium mt-1">{stopAddress.name}</p>
                <p className="text-base">{stopAddress.addressLine}</p>
                <p className="font-label text-2xl font-semibold tabular-nums mt-1">
                  {stopAddress.pincode}
                </p>

                {shipment.isDemo ? (
                  <p className="text-sm text-muted mt-2 tabular-nums">
                    {formatPhone(stopAddress.phone)} (Demo number)
                  </p>
                ) : (
                  <a
                    href={`tel:${stopAddress.phone}`}
                    className="mt-3 inline-flex items-center justify-center min-h-(--size-tap) px-4 py-2 rounded-control border border-control bg-paper text-ink font-medium no-underline hover:bg-ground"
                  >
                    Call {stopAddress.name}
                  </a>
                )}
              </div>

              <div className="text-sm space-y-1">
                <p>
                  <span className="font-label text-muted">Parcel: </span>
                  {shipment.parcel.description},{' '}
                  <span className="tabular-nums">{formatWeightKg(shipment.parcel.weightGrams)}</span>
                </p>
                {shipment.status === 'ASSIGNED' && (
                  <p>
                    <span className="font-label text-muted">Then deliver to: </span>
                    {shipment.receiver.city}{' '}
                    <span className="tabular-nums">{shipment.receiver.pincode}</span>
                  </p>
                )}
              </div>
            </div>
          </article>

          <div className="driver-action-bar fixed inset-x-0 bottom-0 px-4 pt-3 bg-paper border-t-2 border-ink lg:static lg:p-0 lg:bg-transparent lg:border-0">
            <div className="max-w-md mx-auto flex flex-col gap-2">
              {!confirming ? (
                <Button
                  variant="main"
                  className="w-full min-h-(--size-tap-driver) text-xl font-label"
                  onClick={() => setConfirming(true)}
                >
                  {copy.button}
                </Button>
              ) : (
                <>
                  <Button
                    variant="main"
                    working={saving}
                    workingLabel="Saving…"
                    className="w-full min-h-(--size-tap-driver) text-xl font-label"
                    onClick={() => void handleConfirm(shipment.id, nextStatus)}
                  >
                    {copy.confirm}
                  </Button>
                  <Button
                    variant="plain"
                    disabled={saving}
                    className="w-full"
                    onClick={() => setConfirming(false)}
                  >
                    Not yet
                  </Button>
                </>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
