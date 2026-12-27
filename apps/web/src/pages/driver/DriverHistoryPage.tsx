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

export function DriverHistoryPage() {
  const [page, setPage] = useState(1);

  useEffect(() => {
    document.title = 'History | LogiFlow';
  }, []);

  const query = useQuery({
    queryKey: ['shipments', 'driver-history', page],
    queryFn: () =>
      apiFetch<PaginatedResponse<ShipmentListItem>>(`/api/shipments?page=${page}&limit=25`),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });

  return (
    <div className="flex flex-col gap-4 max-w-(--size-form)">
      <h1 className="font-label text-2xl font-semibold text-ink">History</h1>

      {query.isPending && (
        <div className="bg-paper border border-rule p-4 space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      )}

      {query.isError && (
        <Notice tone="danger">
          <p className="font-semibold">Could not load your history.</p>
          <p className="mt-2">{query.error.message}</p>
          <Button variant="plain" className="mt-4" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </Notice>
      )}

      {query.isSuccess && query.data.items.length === 0 && (
        <EmptyState message="No shipments yet. Your deliveries appear here." />
      )}

      {query.isSuccess && query.data.items.length > 0 && (
        <>
          <ul className="bg-paper border border-rule rounded-card shadow-card divide-y divide-rule overflow-hidden">
            {query.data.items.map((item) => (
              <li key={item.id}>
                <Link
                  to={`/shipments/${item.id}`}
                  className="block p-4 no-underline text-ink hover:bg-ground"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">
                      <TrackingNumber value={item.trackingNumber} />
                    </span>
                    <StatusTag status={item.status} />
                  </div>
                  <p className="text-sm text-ink mt-1">{item.receiverCity}</p>
                  <p className="text-sm text-muted mt-1 tabular-nums">
                    {item.deliveredAt
                      ? `Delivered ${formatDateIst(item.deliveredAt)}`
                      : `Expected ${formatDateIst(item.expectedDeliveryAt)}`}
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
