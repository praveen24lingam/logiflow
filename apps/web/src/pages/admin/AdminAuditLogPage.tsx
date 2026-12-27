import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { apiFetch } from '../../api/client';
import type { PaginatedResponse } from '../../api/types';
import { EmptyState } from '../../components/EmptyState';
import { Field } from '../../components/Field';
import { Notice } from '../../components/Notice';
import { Pagination } from '../../components/Pagination';
import { Select } from '../../components/Select';
import { Skeleton } from '../../components/Skeleton';
import { TrackingNumber } from '../../components/TrackingNumber';
import { formatDateTimeIst } from '../../lib/format';

interface AuditLogItem {
  id: string;
  action: string;
  actor: { userId: string; name: string; role: string };
  entityType: 'SHIPMENT' | 'USER' | 'NOTIFICATION';
  entityId: string;
  entityLabel: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  requestId: string;
  createdAt: string;
}

const ACTION_LABELS: Record<string, string> = {
  SHIPMENT_BOOKED: 'Booked shipment',
  DRIVER_ASSIGNED: 'Assigned driver',
  DRIVER_REASSIGNED: 'Changed the driver',
  STATUS_CHANGED: 'Updated status',
  SHIPMENT_CANCELLED: 'Cancelled shipment',
  DRIVER_CREATED: 'Added driver',
  NOTIFICATION_RETRIED: 'Retried email',
};

export function AdminAuditLogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Number.parseInt(searchParams.get('page') ?? '1', 10) || 1;
  const action = searchParams.get('action') ?? '';
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Audit log | LogiFlow';
  }, []);

  const queryString = new URLSearchParams({
    page: String(page),
    limit: '25',
    ...(action ? { action } : {}),
  }).toString();

  const query = useQuery({
    queryKey: ['audit-logs', queryString],
    queryFn: () => apiFetch<PaginatedResponse<AuditLogItem>>(`/api/audit-logs?${queryString}`),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-label text-2xl font-semibold text-ink">Audit log</h1>

      <div className="bg-paper border border-rule p-4 max-w-sm">
        <Field id="audit-action" label="Action">
          <Select
            id="audit-action"
            value={action}
            onChange={(e) => {
              const next = new URLSearchParams();
              if (e.target.value) next.set('action', e.target.value);
              next.set('page', '1');
              setSearchParams(next);
            }}
          >
            <option value="">All actions</option>
            {Object.entries(ACTION_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {query.isPending && (
        <div className="bg-paper border border-rule p-4 space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      )}

      {query.isError && (
        <Notice tone="danger">
          <p className="font-semibold">Could not load the audit log.</p>
          <p className="mt-2">{query.error.message}</p>
        </Notice>
      )}

      {query.isSuccess && query.data.items.length === 0 && (
        <EmptyState message="No records for this action yet." />
      )}

      {query.isSuccess && query.data.items.length > 0 && (
        <>
          <div className="hidden lg:block bg-paper border border-rule rounded-card shadow-card overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b-2 border-ink text-left">
                  <th className="py-2 px-3 text-xs font-medium text-muted">Time</th>
                  <th className="py-2 px-3 text-xs font-medium text-muted">Person</th>
                  <th className="py-2 px-3 text-xs font-medium text-muted">Action</th>
                  <th className="py-2 px-3 text-xs font-medium text-muted">Subject</th>
                  <th className="py-2 px-3 text-xs font-medium text-muted">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {query.data.items.map((item) => {
                  const isOpen = expandedId === item.id;
                  return (
                    <tr key={item.id} className="align-top hover:bg-ground/60">
                      <td className="px-3 py-3 tabular-nums whitespace-nowrap">
                        {formatDateTimeIst(item.createdAt)}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {item.actor.name}{' '}
                        <span className="text-muted">({item.actor.role.toLowerCase()})</span>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {ACTION_LABELS[item.action] ?? item.action}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {item.entityType === 'SHIPMENT' ? (
                          <Link to={`/shipments/${item.entityId}`} className="link-quiet">
                            <TrackingNumber value={item.entityLabel} />
                          </Link>
                        ) : (
                          item.entityLabel
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() => setExpandedId(isOpen ? null : item.id)}
                          className="link-quiet cursor-pointer bg-transparent border-0 p-0 text-sm"
                        >
                          {isOpen ? 'Hide details' : 'Show details'}
                        </button>
                        {isOpen && (
                          <div className="mt-2 p-3 bg-ground/60 border border-rule text-xs space-y-1">
                            <p className="tabular-nums">
                              <span className="font-medium">Request ID:</span> {item.requestId}
                            </p>
                            <p>
                              <span className="font-medium">Before:</span>{' '}
                              {item.before ? JSON.stringify(item.before) : 'none'}
                            </p>
                            <p>
                              <span className="font-medium">After:</span>{' '}
                              {item.after ? JSON.stringify(item.after) : 'none'}
                            </p>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <ul className="lg:hidden bg-paper border border-rule rounded-card shadow-card divide-y divide-rule overflow-hidden">
            {query.data.items.map((item) => (
              <li key={item.id} className="p-4 text-sm space-y-1">
                <p className="text-muted tabular-nums">
                  {formatDateTimeIst(item.createdAt)} · {item.actor.name}
                </p>
                <p className="font-medium text-ink">{ACTION_LABELS[item.action] ?? item.action}</p>
                <p>
                  {item.entityType === 'SHIPMENT' ? (
                    <Link to={`/shipments/${item.entityId}`} className="link-quiet">
                      <TrackingNumber value={item.entityLabel} />
                    </Link>
                  ) : (
                    item.entityLabel
                  )}
                </p>
              </li>
            ))}
          </ul>

          <Pagination
            page={query.data.page}
            limit={query.data.limit}
            total={query.data.total}
            totalPages={query.data.totalPages}
            itemLabel="records"
            onPageChange={(nextPage) => {
              const next = new URLSearchParams(searchParams);
              next.set('page', String(nextPage));
              setSearchParams(next);
            }}
          />
        </>
      )}
    </div>
  );
}
