import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ApiError, apiFetch } from '../../api/client';
import type { NotificationItem, PaginatedResponse } from '../../api/types';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { Notice } from '../../components/Notice';
import { Pagination } from '../../components/Pagination';
import { Skeleton } from '../../components/Skeleton';
import { TrackingNumber } from '../../components/TrackingNumber';
import { formatDateTimeIst } from '../../lib/format';

const EMAIL_TYPE_LABELS: Record<string, string> = {
  SHIPMENT_BOOKED: 'Shipment booked',
  SHIPMENT_ASSIGNED: 'Driver assigned',
  SHIPMENT_PICKED_UP: 'Picked up',
  SHIPMENT_IN_TRANSIT: 'In transit',
  SHIPMENT_DELIVERED: 'Delivered',
  SHIPMENT_CANCELLED: 'Cancelled',
};

export function AdminFailedJobsPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'info' | 'danger' | 'success'; text: string } | null>(
    null,
  );

  useEffect(() => {
    document.title = 'Failed jobs | LogiFlow';
  }, []);

  const query = useQuery({
    queryKey: ['notifications', 'FAILED', page],
    queryFn: () =>
      apiFetch<PaginatedResponse<NotificationItem>>(
        `/api/notifications?status=FAILED&page=${page}&limit=25`,
      ),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });

  const handleRetry = async (item: NotificationItem) => {
    setRetryingId(item.id);
    setNotice(null);
    try {
      await apiFetch(`/api/notifications/${item.id}/retry`, { method: 'POST' });
      setNotice({ tone: 'success', text: 'Email queued again.' });
      await queryClient.invalidateQueries({ queryKey: ['notifications'] });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'NOTIFICATION_NOT_FAILED') {
        setNotice({ tone: 'info', text: 'This email is already queued or sent.' });
        await query.refetch();
      } else {
        setNotice({
          tone: 'danger',
          text: err instanceof Error ? err.message : 'Could not retry email.',
        });
      }
    } finally {
      setRetryingId(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="font-label text-2xl font-semibold text-ink">Failed jobs</h1>
        <p className="text-sm text-muted mt-1">
          These emails failed after all attempts. A failed email never changes the shipment.
        </p>
      </div>

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      {query.isPending && (
        <div className="bg-paper border border-rule p-4 space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      )}

      {query.isError && (
        <Notice tone="danger">
          <p className="font-semibold">Could not load failed jobs.</p>
          <p className="mt-2">{query.error.message}</p>
        </Notice>
      )}

      {query.isSuccess && query.data.items.length === 0 && (
        <EmptyState message="No failed emails." />
      )}

      {query.isSuccess && query.data.items.length > 0 && (
        <>
          <div className="hidden lg:block bg-paper border border-rule rounded-card shadow-card overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b-2 border-ink text-left">
                  <th className="py-2 px-3 text-xs font-medium text-muted">Tracking number</th>
                  <th className="py-2 px-3 text-xs font-medium text-muted">Email type</th>
                  <th className="py-2 px-3 text-xs font-medium text-muted">Recipient</th>
                  <th className="py-2 px-3 text-xs font-medium text-muted">Attempts</th>
                  <th className="py-2 px-3 text-xs font-medium text-muted">Last error</th>
                  <th className="py-2 px-3 text-xs font-medium text-muted">Last attempt</th>
                  <th className="py-2 px-3 text-xs font-medium text-muted">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {query.data.items.map((item) => (
                  <tr key={item.id} className="h-(--size-row) hover:bg-ground/60">
                    <td className="px-3 py-2 whitespace-nowrap">
                      <Link to={`/shipments/${item.shipmentId}`} className="link-quiet">
                        <TrackingNumber value={item.trackingNumber} />
                      </Link>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {EMAIL_TYPE_LABELS[item.type] ?? item.type}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">{item.toEmail}</td>
                    <td className="px-3 py-2 tabular-nums whitespace-nowrap">
                      {item.attempts} of {item.maxAttempts}
                    </td>
                    <td className="px-3 py-2 text-danger">{item.lastError ?? 'Unknown error'}</td>
                    <td className="px-3 py-2 tabular-nums whitespace-nowrap">
                      {formatDateTimeIst(item.updatedAt)}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <Button
                        variant="plain"
                        working={retryingId === item.id}
                        workingLabel="Queueing…"
                        disabled={retryingId !== null}
                        onClick={() => void handleRetry(item)}
                      >
                        Retry email
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="lg:hidden bg-paper border border-rule rounded-card shadow-card divide-y divide-rule overflow-hidden">
            {query.data.items.map((item) => (
              <li key={item.id} className="p-4 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <Link to={`/shipments/${item.shipmentId}`} className="link-quiet font-medium">
                    <TrackingNumber value={item.trackingNumber} />
                  </Link>
                  <span className="text-sm text-muted tabular-nums">
                    {item.attempts} of {item.maxAttempts}
                  </span>
                </div>
                <p className="text-sm text-ink">{EMAIL_TYPE_LABELS[item.type] ?? item.type}</p>
                <p className="text-sm text-muted">{item.toEmail}</p>
                <p className="text-sm text-danger">{item.lastError ?? 'Unknown error'}</p>
                <Button
                  variant="plain"
                  working={retryingId === item.id}
                  workingLabel="Queueing…"
                  disabled={retryingId !== null}
                  onClick={() => void handleRetry(item)}
                  className="self-start mt-1"
                >
                  Retry email
                </Button>
              </li>
            ))}
          </ul>

          <Pagination
            page={query.data.page}
            limit={query.data.limit}
            total={query.data.total}
            totalPages={query.data.totalPages}
            itemLabel="emails"
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
}
