import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { apiFetch } from '../../api/client';
import type { NotificationItem, PaginatedResponse } from '../../api/types';
import { EmptyState } from '../../components/EmptyState';
import { Notice } from '../../components/Notice';
import { Pagination } from '../../components/Pagination';
import { SidePanel } from '../../components/SidePanel';
import { Skeleton } from '../../components/Skeleton';
import { formatDateTimeIst } from '../../lib/format';

const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true';

export function AdminSentEmailsPage() {
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<NotificationItem | null>(null);

  useEffect(() => {
    document.title = 'Sent emails | LogiFlow';
  }, []);

  const query = useQuery({
    queryKey: ['notifications', 'SENT', page],
    queryFn: () =>
      apiFetch<PaginatedResponse<NotificationItem>>(
        `/api/notifications?status=SENT&page=${page}&limit=25`,
      ),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-label text-2xl font-semibold text-ink">Sent emails</h1>

      {DEMO_MODE && (
        <Notice tone="info">
          Demo mode. Emails to demo addresses are shown here and are not delivered.
        </Notice>
      )}

      {query.isPending && (
        <div className="bg-paper border border-rule p-4 space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      )}

      {query.isError && (
        <Notice tone="danger">
          <p className="font-semibold">Could not load sent emails.</p>
          <p className="mt-2">{query.error.message}</p>
        </Notice>
      )}

      {query.isSuccess && query.data.items.length === 0 && (
        <EmptyState message="No emails yet. Book or update a shipment to create one." />
      )}

      {query.isSuccess && query.data.items.length > 0 && (
        <>
          <div className="hidden lg:block bg-paper border border-rule rounded-card shadow-card overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b-2 border-ink text-left">
                  <th className="py-2 px-3 text-xs font-medium text-muted">Time</th>
                  <th className="py-2 px-3 text-xs font-medium text-muted">Recipient</th>
                  <th className="py-2 px-3 text-xs font-medium text-muted">Subject</th>
                  <th className="py-2 px-3 text-xs font-medium text-muted">Delivery</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {query.data.items.map((item) => (
                  <tr key={item.id} className="h-(--size-row) hover:bg-ground/60">
                    <td className="px-3 py-2 tabular-nums whitespace-nowrap">
                      {formatDateTimeIst(item.sentAt ?? item.updatedAt)}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">{item.toEmail}</td>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={() => setSelected(item)}
                        className="link-quiet text-left cursor-pointer bg-transparent border-0 p-0"
                      >
                        {item.subject}
                      </button>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-muted">
                      {item.deliveryMode === 'REAL'
                        ? 'Delivered to the provider'
                        : 'Demo, not delivered'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="lg:hidden bg-paper border border-rule rounded-card shadow-card divide-y divide-rule overflow-hidden">
            {query.data.items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => setSelected(item)}
                  className="w-full text-left p-4 bg-paper hover:bg-ground cursor-pointer border-0"
                >
                  <p className="font-medium text-ink">{item.subject}</p>
                  <p className="text-sm text-muted mt-1">{item.toEmail}</p>
                  <p className="text-sm text-muted mt-1 tabular-nums">
                    {formatDateTimeIst(item.sentAt ?? item.updatedAt)} ·{' '}
                    {item.deliveryMode === 'REAL'
                      ? 'Delivered to the provider'
                      : 'Demo, not delivered'}
                  </p>
                </button>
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

      <SidePanel
        open={Boolean(selected)}
        title={selected?.subject ?? 'Email'}
        onClose={() => setSelected(null)}
      >
        {selected && (
          <div className="flex flex-col gap-3 text-sm">
            <p>
              <span className="font-label text-muted">To: </span>
              {selected.toEmail}
            </p>
            <p>
              <span className="font-label text-muted">Delivery: </span>
              {selected.deliveryMode === 'REAL'
                ? 'Delivered to the provider'
                : 'Demo, not delivered'}
            </p>
            <p className="tabular-nums">
              <span className="font-label text-muted">Time: </span>
              {formatDateTimeIst(selected.sentAt ?? selected.updatedAt)}
            </p>
            <pre className="whitespace-pre-wrap font-body bg-ground/60 border border-rule p-4 text-ink">
              {selected.body}
            </pre>
          </div>
        )}
      </SidePanel>
    </div>
  );
}
