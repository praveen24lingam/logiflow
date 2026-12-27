import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Link } from 'react-router';
import { apiFetch } from '../../api/client';
import type { ShipmentListItem, ShipmentStatus } from '../../api/types';
import { Notice } from '../../components/Notice';
import { Skeleton } from '../../components/Skeleton';
import { StatusMark } from '../../components/StatusMark';
import { TrackingNumber } from '../../components/TrackingNumber';
import { formatDateIst, formatTimeIst, STATUS_LABELS } from '../../lib/format';

interface DashboardResponse {
  generatedAt: string;
  shipmentsByStatus: Record<ShipmentStatus, number>;
  delayed: {
    total: number;
    items: ShipmentListItem[];
  };
  deliveriesPerDay: Array<{ date: string; count: number }>;
}

const ALL_STATUSES: ShipmentStatus[] = [
  'BOOKED',
  'ASSIGNED',
  'PICKED_UP',
  'IN_TRANSIT',
  'DELIVERED',
  'CANCELLED',
];

function daysLate(expectedIso: string, nowIso: string): number {
  const diffMs = new Date(nowIso).getTime() - new Date(expectedIso).getTime();
  return Math.max(1, Math.floor(diffMs / (24 * 60 * 60 * 1000)));
}

export function AdminDashboardPage() {
  useEffect(() => {
    document.title = 'Dashboard | LogiFlow';
  }, []);

  const query = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => apiFetch<DashboardResponse>('/api/dashboard'),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });

  if (query.isPending) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (query.isError) {
    return (
      <Notice tone="danger">
        <p className="font-semibold">Could not load the dashboard.</p>
        <p className="mt-2">{query.error.message}</p>
      </Notice>
    );
  }

  const data = query.data;
  const maxDeliveries = Math.max(1, ...data.deliveriesPerDay.map((d) => d.count));
  const totalDeliveries = data.deliveriesPerDay.reduce((sum, d) => sum + d.count, 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <h1 className="font-label text-2xl font-semibold text-ink">Dashboard</h1>
        <p className="text-sm text-muted tabular-nums">
          Updated at {formatTimeIst(new Date(data.generatedAt))}
        </p>
      </div>

      {/* Ruled row of six status counts */}
      <section aria-label="Shipments by status" className="bg-paper border border-rule rounded-card shadow-card overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-6 divide-y lg:divide-y-0 lg:divide-x divide-rule">
          {ALL_STATUSES.map((status) => (
            <Link
              key={status}
              to={`/admin/shipments?status=${status}`}
              className="p-4 flex flex-col gap-2 no-underline text-ink hover:bg-ground/60"
            >
              <div className="flex items-center gap-2 text-muted text-sm">
                <StatusMark status={status} className="w-4 h-4 shrink-0" />
                <span>{STATUS_LABELS[status]}</span>
              </div>
              <span className="font-label text-3xl font-semibold tabular-nums text-ink">
                {data.shipmentsByStatus[status]}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Delayed shipments */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <h2 className="font-label text-xl font-semibold text-ink">Delayed shipments</h2>
          {data.delayed.total > 0 && (
            <Link to="/admin/shipments?delayed=true" className="link-quiet text-sm">
              See all {data.delayed.total}
            </Link>
          )}
        </div>

        {data.delayed.total === 0 ? (
          <p className="bg-paper border border-rule p-4 text-sm text-muted">
            No shipment is delayed.
          </p>
        ) : (
          <div className="bg-paper border border-rule rounded-card shadow-card overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead className="bg-ground">
                <tr className="border-b border-rule text-left">
                  <th className="py-3 px-4 text-xs font-semibold text-muted">Tracking number</th>
                  <th className="py-3 px-4 text-xs font-semibold text-muted">Route</th>
                  <th className="py-3 px-4 text-xs font-semibold text-muted">Driver</th>
                  <th className="py-3 px-4 text-xs font-semibold text-muted">Expected</th>
                  <th className="py-3 px-4 text-xs font-semibold text-muted">Days late</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {data.delayed.items.map((item) => (
                  <tr key={item.id} className="h-(--size-row) hover:bg-ground/60">
                    <td className="px-3 py-2 whitespace-nowrap">
                      <Link
                        to={`/admin/shipments?shipment=${item.id}`}
                        className="link-quiet font-medium"
                      >
                        <TrackingNumber value={item.trackingNumber} />
                      </Link>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {item.senderCity} to {item.receiverCity}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {item.driver ? item.driver.name : 'None'}
                    </td>
                    <td className="px-3 py-2 tabular-nums whitespace-nowrap">
                      {formatDateIst(item.expectedDeliveryAt)}
                    </td>
                    <td className="px-3 py-2 tabular-nums whitespace-nowrap text-danger font-medium">
                      {daysLate(item.expectedDeliveryAt, data.generatedAt)} d
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 14-day deliveries inline SVG bar chart */}
      <section className="flex flex-col gap-3">
        <h2 className="font-label text-xl font-semibold text-ink">
          Deliveries per day, last 14 days
        </h2>

        {totalDeliveries === 0 ? (
          <p className="bg-paper border border-rule p-4 text-sm text-muted">
            No deliveries in the last 14 days.
          </p>
        ) : (
          <div className="bg-paper border border-rule rounded-card shadow-card p-5">
            <svg
              viewBox="0 0 700 150"
              className="w-full h-auto block text-signal"
              role="img"
              aria-label="Bar chart of deliveries per day over the last 14 days"
            >
              {data.deliveriesPerDay.map((entry, idx) => {
                const slotWidth = 50;
                const barWidth = 28;
                const x = idx * slotWidth + 11;
                const barHeight = Math.round((entry.count / maxDeliveries) * 96);
                const y = 116 - barHeight;
                const showLabel = idx % 2 === 0;
                const dayLabel = entry.date.slice(5);

                return (
                  <g key={entry.date}>
                    <rect x={x} y={y} width={barWidth} height={barHeight} rx="4" fill="currentColor" />
                    <text
                      x={x + barWidth / 2}
                      y={y - 6}
                      textAnchor="middle"
                      fontSize="11"
                      fill="var(--color-ink)"
                    >
                      {entry.count}
                    </text>
                    <text
                      x={x + barWidth / 2}
                      y={136}
                      textAnchor="middle"
                      fontSize="10"
                      fill="var(--color-muted)"
                      className={showLabel ? '' : 'hidden md:inline'}
                    >
                      {dayLabel}
                    </text>
                  </g>
                );
              })}
            </svg>

            <table className="sr-only">
              <caption>Deliveries per day, last 14 days</caption>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Deliveries</th>
                </tr>
              </thead>
              <tbody>
                {data.deliveriesPerDay.map((entry) => (
                  <tr key={entry.date}>
                    <td>{entry.date}</td>
                    <td>{entry.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
