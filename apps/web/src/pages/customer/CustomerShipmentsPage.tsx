import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { apiFetch } from '../../api/client';
import type { PaginatedResponse, ShipmentListItem } from '../../api/types';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { Notice } from '../../components/Notice';
import { Pagination } from '../../components/Pagination';
import { Skeleton } from '../../components/Skeleton';
import { StatusTag } from '../../components/StatusTag';
import { TrackingNumber } from '../../components/TrackingNumber';
import { formatDateIst } from '../../lib/format';

export function CustomerShipmentsPage() {
  const [page, setPage] = useState(1);

  useEffect(() => {
    document.title = 'Your shipments | LogiFlow';
  }, []);

  const query = useQuery({
    queryKey: ['shipments', 'customer', page],
    queryFn: () =>
      apiFetch<PaginatedResponse<ShipmentListItem>>(`/api/shipments?page=${page}&limit=25`),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-label text-2xl font-semibold text-ink">Your shipments</h1>
      </div>

      {query.isPending && (
        <div className="bg-paper border border-rule p-4 space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      )}

      {query.isError && (
        <Notice tone="danger">
          <p className="font-semibold">Could not load your shipments.</p>
          <p className="mt-2">{query.error.message}</p>
          <Button variant="plain" className="mt-4" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </Notice>
      )}

      {query.isSuccess && query.data.items.length === 0 && (
        <EmptyState
          message="No shipments yet. Book your first parcel and follow it here."
          action={
            <Link
              to="/shipments/new"
              className="inline-flex items-center justify-center min-h-(--size-tap) px-4 py-2 rounded-control bg-signal border border-ink text-ink font-medium no-underline hover:bg-signal-press"
            >
              Book a shipment
            </Link>
          }
        />
      )}

      {query.isSuccess && query.data.items.length > 0 && (
        <>
          <div className="hidden lg:block bg-paper border border-ink overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b-2 border-ink text-left">
                  <th className="py-2 px-4 text-xs font-medium text-muted">Tracking number</th>
                  <th className="py-2 px-4 text-xs font-medium text-muted">Receiver</th>
                  <th className="py-2 px-4 text-xs font-medium text-muted">Destination</th>
                  <th className="py-2 px-4 text-xs font-medium text-muted">Status</th>
                  <th className="py-2 px-4 text-xs font-medium text-muted">Booked</th>
                  <th className="py-2 px-4 text-xs font-medium text-muted">Expected</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {query.data.items.map((item) => (
                  <tr key={item.id} className="h-(--size-row)">
                    <td className="px-4 py-2">
                      <Link
                        to={`/shipments/${item.id}`}
                        className="link-quiet font-medium"
                      >
                        <TrackingNumber value={item.trackingNumber} />
                      </Link>
                    </td>
                    <td className="px-4 py-2">{item.receiverName}</td>
                    <td className="px-4 py-2">{item.receiverCity}</td>
                    <td className="px-4 py-2">
                      <StatusTag status={item.status} />
                    </td>
                    <td className="px-4 py-2 tabular-nums">{formatDateIst(item.createdAt)}</td>
                    <td className="px-4 py-2 tabular-nums">
                      {formatDateIst(item.expectedDeliveryAt)}
                      {item.isDelayed && (
                        <span className="ml-2 text-danger font-medium">Delayed</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="lg:hidden bg-paper border border-ink divide-y divide-rule">
            {query.data.items.map((item) => (
              <li key={item.id}>
                <Link
                  to={`/shipments/${item.id}`}
                  className="block p-4 no-underline text-ink hover:bg-ground"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">
                      <TrackingNumber value={item.trackingNumber} />
                    </span>
                    <StatusTag status={item.status} />
                  </div>
                  <p className="text-sm text-ink mt-1">
                    {item.receiverName}, {item.receiverCity}
                  </p>
                  <p className="text-sm text-muted mt-1 tabular-nums">
                    Expected {formatDateIst(item.expectedDeliveryAt)}
                    {item.isDelayed && (
                      <span className="ml-2 text-danger font-medium">Delayed</span>
                    )}
                  </p>
                </Link>
              </li>
            ))}
          </ul>

          <Pagination
            page={query.data.page}
            limit={query.data.limit}
            total={query.data.total}
            totalPages={query.data.totalPages}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
}
