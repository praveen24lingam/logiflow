import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { ApiError, apiFetch } from '../../api/client';
import type { ShipmentDetailResponse } from '../../api/types';
import { useAuth } from '../../auth/AuthProvider';
import { Button } from '../../components/Button';
import { Notice } from '../../components/Notice';
import { Skeleton } from '../../components/Skeleton';
import { Waybill } from '../../components/Waybill';
import { formatTrackingNumber } from '../../lib/format';

export function WaybillPage() {
  const { shipmentId } = useParams();
  const location = useLocation();
  const { user } = useAuth();
  const initialNotice = (location.state as { notice?: string } | null)?.notice ?? null;
  const [notice, setNotice] = useState<{ tone: 'info' | 'danger' | 'success'; text: string } | null>(
    initialNotice ? { tone: 'success', text: initialNotice } : null,
  );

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
            <Button variant="plain" onClick={() => window.print()}>
              Print waybill
            </Button>
          </>
        }
        helpText={
          shipment.status === 'BOOKED' || shipment.status === 'ASSIGNED'
            ? 'You can cancel until the driver collects the parcel.'
            : shipment.status === 'DELIVERED'
              ? 'This shipment is complete.'
              : shipment.status === 'CANCELLED'
                ? 'This shipment was cancelled before pickup.'
                : 'The parcel was collected, so it can no longer be cancelled.'
        }
      />
    </div>
  );
}
