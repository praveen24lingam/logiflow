import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { apiFetch } from '../../api/client';
import type { PaginatedResponse, ShipmentListItem } from '../../api/types';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { Field } from '../../components/Field';
import { Notice } from '../../components/Notice';
import { Pagination } from '../../components/Pagination';
import { Select } from '../../components/Select';
import { Skeleton } from '../../components/Skeleton';
import { STATUS_BORDER_LEFT_CLASSES } from '../../components/StatusBlock';
import { StatusTag } from '../../components/StatusTag';
import { TextInput } from '../../components/TextInput';
import { TrackingNumber } from '../../components/TrackingNumber';
import { formatDateIst, STATUS_LABELS, STATUS_ORDER } from '../../lib/format';

export function CustomerShipmentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Number.parseInt(searchParams.get('page') ?? '1', 10) || 1;
  const status = searchParams.get('status') ?? '';
  const urlQ = searchParams.get('q') ?? '';
  const [searchInput, setSearchInput] = useState(urlQ);

  useEffect(() => {
    document.title = 'Your shipments | LogiFlow';
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput === urlQ) return;
      const next = new URLSearchParams(searchParams);
      if (searchInput.trim()) {
        next.set('q', searchInput.trim());
      } else {
        next.delete('q');
      }
      next.set('page', '1');
      setSearchParams(next, { replace: true });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, urlQ, searchParams, setSearchParams]);

  const queryString = new URLSearchParams({
    page: String(page),
    limit: '25',
    ...(urlQ ? { q: urlQ } : {}),
    ...(status ? { status } : {}),
  }).toString();

  const query = useQuery({
    queryKey: ['shipments', 'customer', queryString],
    queryFn: () => apiFetch<PaginatedResponse<ShipmentListItem>>(`/api/shipments?${queryString}`),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });

  const hasFilters = Boolean(urlQ || status);

  const clearFilters = () => {
    setSearchInput('');
    setSearchParams({});
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-label text-2xl font-semibold text-ink">Your shipments</h1>
      </div>

      <div className="bg-paper border border-rule rounded-card shadow-card p-5 grid md:grid-cols-2 lg:grid-cols-3 gap-4 items-end">
        <Field id="customer-search" label="Tracking number, or receiver name starts with">
          <TextInput
            id="customer-search"
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </Field>
        <Field id="customer-status" label="Status">
          <Select
            id="customer-status"
            value={status}
            onChange={(e) => {
              const next = new URLSearchParams(searchParams);
              if (e.target.value) {
                next.set('status', e.target.value);
              } else {
                next.delete('status');
              }
              next.set('page', '1');
              setSearchParams(next);
            }}
          >
            <option value="">All statuses</option>
            {[...STATUS_ORDER, 'CANCELLED' as const].map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </Select>
        </Field>
        {hasFilters && (
          <div>
            <Button variant="quiet" onClick={clearFilters}>
              Clear filters
            </Button>
          </div>
        )}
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
        hasFilters ? (
          <EmptyState
            message="No shipments match. Check the tracking number or clear the filters."
            action={
              <Button variant="plain" onClick={clearFilters}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <EmptyState
            message="No shipments yet. Book your first parcel and follow it here."
            action={
              <Link
                to="/shipments/new"
                className="inline-flex items-center justify-center min-h-(--size-tap) px-4 py-2 rounded-control bg-signal text-paper font-medium no-underline hover:bg-signal-press transition-colors"
              >
                Book a shipment
              </Link>
            }
          />
        )
      )}

      {query.isSuccess && query.data.items.length > 0 && (
        <>
          <div className="hidden lg:block bg-paper border border-rule rounded-card shadow-card overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead className="bg-ground">
                <tr className="border-b border-rule text-left">
                  <th className="py-3 px-4 text-xs font-semibold text-muted">Tracking number</th>
                  <th className="py-3 px-4 text-xs font-semibold text-muted">Receiver</th>
                  <th className="py-3 px-4 text-xs font-semibold text-muted">Destination</th>
                  <th className="py-3 px-4 text-xs font-semibold text-muted">Status</th>
                  <th className="py-3 px-4 text-xs font-semibold text-muted">Booked</th>
                  <th className="py-3 px-4 text-xs font-semibold text-muted">Expected</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {query.data.items.map((item) => (
                  <tr
                    key={item.id}
                    className={`h-(--size-row) ${STATUS_BORDER_LEFT_CLASSES[item.status]} hover:bg-ground/60`}
                  >
                    <td className="px-4 py-2 whitespace-nowrap">
                      <Link to={`/shipments/${item.id}`} className="link-quiet font-medium">
                        <TrackingNumber value={item.trackingNumber} />
                      </Link>
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap">{item.receiverName}</td>
                    <td className="px-4 py-2 whitespace-nowrap">{item.receiverCity}</td>
                    <td className="px-4 py-2 whitespace-nowrap">
                      <StatusTag status={item.status} />
                    </td>
                    <td className="px-4 py-2 tabular-nums whitespace-nowrap">{formatDateIst(item.createdAt)}</td>
                    <td className="px-4 py-2 tabular-nums whitespace-nowrap">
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

          <ul className="lg:hidden bg-paper border border-rule rounded-card shadow-card divide-y divide-rule overflow-hidden">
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
