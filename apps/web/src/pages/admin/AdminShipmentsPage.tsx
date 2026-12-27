import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ApiError, apiFetch } from '../../api/client';
import type {
  DriverListItem,
  PaginatedResponse,
  ShipmentDetailResponse,
  ShipmentListItem,
} from '../../api/types';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { Field } from '../../components/Field';
import { Notice } from '../../components/Notice';
import { Pagination } from '../../components/Pagination';
import { Select } from '../../components/Select';
import { SidePanel } from '../../components/SidePanel';
import { Skeleton } from '../../components/Skeleton';
import {
  STATUS_BORDER_LEFT_CLASSES,
  STATUS_TINT_CLASSES,
  StatusBlock,
} from '../../components/StatusBlock';
import { StatusTag } from '../../components/StatusTag';
import { TextInput } from '../../components/TextInput';
import { TrackingNumber } from '../../components/TrackingNumber';
import {
  formatDateIst,
  formatTrackingNumber,
  formatWeightKg,
  STATUS_LABELS,
  STATUS_ORDER,
} from '../../lib/format';

export function AdminShipmentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const page = Number.parseInt(searchParams.get('page') ?? '1', 10) || 1;
  const selectedId = searchParams.get('shipment');
  const urlQ = searchParams.get('q') ?? '';
  const status = searchParams.get('status') ?? '';
  const driverId = searchParams.get('driverId') ?? '';
  const from = searchParams.get('from') ?? '';
  const to = searchParams.get('to') ?? '';
  const delayed = searchParams.get('delayed') === 'true';

  const [searchInput, setSearchInput] = useState(urlQ);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null);
  const [panelNotice, setPanelNotice] = useState<{
    tone: 'info' | 'danger' | 'success';
    text: string;
  } | null>(null);
  const [assigning, setAssigning] = useState(false);

  useEffect(() => {
    document.title = 'Shipments | LogiFlow';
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

  const activeFilterCount = [urlQ, status, driverId, from, to, delayed ? '1' : ''].filter(
    Boolean,
  ).length;

  const queryString = new URLSearchParams({
    page: String(page),
    limit: '25',
    ...(urlQ ? { q: urlQ } : {}),
    ...(status ? { status } : {}),
    ...(driverId ? { driverId } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(delayed ? { delayed: 'true' } : {}),
  }).toString();

  const listQuery = useQuery({
    queryKey: ['shipments', 'admin', queryString],
    queryFn: () => apiFetch<PaginatedResponse<ShipmentListItem>>(`/api/shipments?${queryString}`),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });

  const detailQuery = useQuery({
    queryKey: ['shipment', selectedId],
    queryFn: () => apiFetch<ShipmentDetailResponse>(`/api/shipments/${selectedId}`),
    enabled: Boolean(selectedId),
  });

  const driversQuery = useQuery({
    queryKey: ['drivers', 'all'],
    queryFn: () => apiFetch<PaginatedResponse<DriverListItem>>('/api/drivers?limit=100'),
  });

  const setFilterParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    next.set('page', '1');
    setSearchParams(next);
  };

  const clearFilters = () => {
    setSearchInput('');
    const next = new URLSearchParams();
    if (selectedId) next.set('shipment', selectedId);
    setSearchParams(next);
  };

  const openPanel = (shipmentId: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('shipment', shipmentId);
    setSearchParams(next);
    setSelectedDriverId(null);
    setPanelNotice(null);
  };

  const closePanel = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('shipment');
    setSearchParams(next);
    setSelectedDriverId(null);
    setPanelNotice(null);
  };

  const handleAssign = async () => {
    if (!selectedId || !selectedDriverId || !detailQuery.data) return;
    const shipment = detailQuery.data.shipment;
    const chosenDriver = driversQuery.data?.items.find((d) => d.id === selectedDriverId);
    setAssigning(true);
    setPanelNotice(null);

    try {
      const updated = await apiFetch<ShipmentDetailResponse>(
        `/api/shipments/${selectedId}/assign`,
        {
          method: 'POST',
          body: {
            driverId: selectedDriverId,
            expectedDriverId: shipment.driver?.id ?? null,
          },
        },
      );
      queryClient.setQueryData(['shipment', selectedId], updated);
      await queryClient.invalidateQueries({ queryKey: ['shipments', 'admin'] });
      await queryClient.invalidateQueries({ queryKey: ['drivers'] });
      setSelectedDriverId(null);
      setPanelNotice({
        tone: 'success',
        text: `${updated.shipment.driver?.name ?? 'Driver'} is assigned.`,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'DRIVER_BUSY') {
          setPanelNotice({
            tone: 'danger',
            text: `${chosenDriver?.name ?? 'This driver'} was just assigned to another shipment. Choose a different driver.`,
          });
          setSelectedDriverId(null);
          await driversQuery.refetch();
        } else if (err.code === 'SHIPMENT_CHANGED') {
          const details = err.details as { driver?: { name?: string } } | null;
          setPanelNotice({
            tone: 'danger',
            text: `Another admin already assigned ${details?.driver?.name ?? 'another driver'} to this shipment.`,
          });
          await detailQuery.refetch();
          await queryClient.invalidateQueries({ queryKey: ['shipments', 'admin'] });
          await driversQuery.refetch();
        } else if (err.code === 'INVALID_STATUS_TRANSITION') {
          const details = err.details as { status?: keyof typeof STATUS_LABELS } | null;
          const label = details?.status ? STATUS_LABELS[details.status].toLowerCase() : 'updated';
          setPanelNotice({
            tone: 'danger',
            text: `This shipment is now ${label}, so the driver can no longer be changed.`,
          });
          await detailQuery.refetch();
        } else {
          setPanelNotice({ tone: 'danger', text: err.message });
        }
      } else {
        setPanelNotice({ tone: 'danger', text: 'Could not assign driver. Try again.' });
      }
    } finally {
      setAssigning(false);
    }
  };

  const freeDrivers = driversQuery.data?.items.filter((d) => !d.activeShipment) ?? [];
  const chosenDriver = driversQuery.data?.items.find((d) => d.id === selectedDriverId);

  const hasPanel = Boolean(selectedId);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <h1 className="font-label text-2xl font-semibold text-ink">Shipments</h1>
        <div className="flex items-center gap-4">
          <Button
            variant="plain"
            className="lg:hidden"
            onClick={() => setFiltersOpen((prev) => !prev)}
            aria-expanded={filtersOpen}
          >
            {activeFilterCount > 0 ? `Filters (${activeFilterCount})` : 'Filters'}
          </Button>
          {listQuery.isSuccess && (
            <p className="text-sm text-muted tabular-nums">{listQuery.data.total} shipments</p>
          )}
        </div>
      </div>

      <div className={hasPanel ? 'shipments-split' : 'flex flex-col gap-4'}>
        <div className="flex flex-col gap-4 min-w-0">
          <section
            aria-label="Filters"
            className={`${filtersOpen ? 'grid' : 'hidden'} lg:grid bg-paper border border-rule rounded-card shadow-card p-5 grid-cols-1 md:grid-cols-2 ${
              hasPanel ? 'lg:grid-cols-3' : 'lg:grid-cols-6'
            } gap-3 items-end`}
          >
            <div className={hasPanel ? 'md:col-span-2 lg:col-span-3' : 'lg:col-span-2'}>
              <Field id="admin-search" label="Tracking number, or receiver name starts with">
                <TextInput
                  id="admin-search"
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                />
              </Field>
            </div>

            <Field id="admin-status" label="Status">
              <Select
                id="admin-status"
                value={status}
                onChange={(e) => setFilterParam('status', e.target.value)}
              >
                <option value="">All</option>
                {[...STATUS_ORDER, 'CANCELLED' as const].map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABELS[s]}
                  </option>
                ))}
              </Select>
            </Field>

            <Field id="admin-driver" label="Driver">
              <Select
                id="admin-driver"
                value={driverId}
                onChange={(e) => setFilterParam('driverId', e.target.value)}
              >
                <option value="">All</option>
                {driversQuery.data?.items.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </Field>

            <Field id="admin-from" label="Booked from">
              <TextInput
                id="admin-from"
                type="date"
                value={from}
                onChange={(e) => setFilterParam('from', e.target.value)}
              />
            </Field>

            <Field id="admin-to" label="Booked to">
              <TextInput
                id="admin-to"
                type="date"
                value={to}
                onChange={(e) => setFilterParam('to', e.target.value)}
              />
            </Field>

            <div
              className={`${
                hasPanel ? 'md:col-span-2 lg:col-span-3' : 'lg:col-span-6'
              } flex flex-wrap items-center justify-between gap-4 pt-1`}
            >
              <label className="inline-flex items-center gap-2 text-sm text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={delayed}
                  onChange={(e) => setFilterParam('delayed', e.target.checked ? 'true' : '')}
                />
                Delayed only
              </label>
              {activeFilterCount > 0 && (
                <Button variant="quiet" onClick={clearFilters}>
                  Clear filters
                </Button>
              )}
            </div>
          </section>

      {listQuery.isPending && (
        <div className="bg-paper border border-rule p-4 space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      )}

      {listQuery.isError && (
        <Notice tone="danger">
          <p className="font-semibold">Could not load shipments.</p>
          <p className="mt-2">{listQuery.error.message}</p>
          <Button variant="plain" className="mt-4" onClick={() => void listQuery.refetch()}>
            Try again
          </Button>
        </Notice>
      )}

      {listQuery.isSuccess && listQuery.data.items.length === 0 && (
        activeFilterCount > 0 ? (
          <EmptyState
            message="No shipments match. Check the tracking number or clear the filters."
            action={
              <Button variant="plain" onClick={clearFilters}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <EmptyState message="Shipments appear here when customers book them." />
        )
      )}

      {listQuery.isSuccess && listQuery.data.items.length > 0 && (
        <>
          <div className="hidden lg:block bg-paper border border-rule rounded-card shadow-card overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead className="bg-ground">
                <tr className="border-b border-rule text-left">
                  <th className="py-3 px-3 text-xs font-semibold text-muted">Tracking number</th>
                  <th className="py-3 px-3 text-xs font-semibold text-muted">Status</th>
                  <th className="py-3 px-3 text-xs font-semibold text-muted">Customer</th>
                  <th className="py-3 px-3 text-xs font-semibold text-muted">Route</th>
                  <th className="py-3 px-3 text-xs font-semibold text-muted">Driver</th>
                  <th className="py-3 px-3 text-xs font-semibold text-muted">Booked</th>
                  <th className="py-3 px-3 text-xs font-semibold text-muted">Expected</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {listQuery.data.items.map((item) => {
                  const isSelected = selectedId === item.id;
                  return (
                    <tr
                      key={item.id}
                      aria-selected={isSelected || undefined}
                      className={`h-(--size-row) ${STATUS_BORDER_LEFT_CLASSES[item.status]} ${
                        isSelected ? STATUS_TINT_CLASSES[item.status] : 'hover:bg-ground/60'
                      }`}
                    >
                      <td className="px-3 py-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openPanel(item.id)}
                          className="link-quiet font-medium cursor-pointer bg-transparent border-0 p-0"
                        >
                          <TrackingNumber value={item.trackingNumber} />
                        </button>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <StatusTag status={item.status} />
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">{item.customer.name}</td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {item.senderCity} to {item.receiverCity}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">{item.driver ? item.driver.name : 'None'}</td>
                      <td className="px-3 py-2 tabular-nums whitespace-nowrap">{formatDateIst(item.createdAt)}</td>
                      <td className="px-3 py-2 tabular-nums whitespace-nowrap">
                        {formatDateIst(item.expectedDeliveryAt)}
                        {item.isDelayed && (
                          <span className="ml-2 text-danger font-medium">Delayed</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <ul className="lg:hidden bg-paper border border-rule rounded-card shadow-card divide-y divide-rule overflow-hidden">
            {listQuery.data.items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => openPanel(item.id)}
                  className="w-full text-left p-4 bg-paper hover:bg-ground cursor-pointer border-0"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">
                      <TrackingNumber value={item.trackingNumber} />
                    </span>
                    <StatusTag status={item.status} />
                  </div>
                  <p className="text-sm text-muted mt-1">
                    {item.senderCity} to {item.receiverCity} · {item.driver ? item.driver.name : 'No driver'}
                  </p>
                </button>
              </li>
            ))}
          </ul>

          <Pagination
            page={listQuery.data.page}
            limit={listQuery.data.limit}
            total={listQuery.data.total}
            totalPages={listQuery.data.totalPages}
            onPageChange={(nextPage) => {
              const next = new URLSearchParams(searchParams);
              next.set('page', String(nextPage));
              setSearchParams(next);
            }}
          />
        </>
      )}

        </div>

        <SidePanel
          open={hasPanel}
          inlineOnDesktop
          title={
            detailQuery.data?.shipment.actions.canAssign
              ? 'Assign a driver'
              : 'Shipment details'
          }
          onClose={closePanel}
        >
        {detailQuery.isPending && (
          <div className="space-y-3">
            <Skeleton className="h-6 w-32" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        )}

        {detailQuery.isError && <Notice tone="danger">We could not find this shipment.</Notice>}

        {detailQuery.isSuccess && (
          <>
            {panelNotice && <Notice tone={panelNotice.tone}>{panelNotice.text}</Notice>}

            <div className="border border-rule rounded-control overflow-hidden">
              <div className="bg-ink text-paper px-4 py-3">
                <p className="text-lg font-semibold">
                  <TrackingNumber value={detailQuery.data.shipment.trackingNumber} />
                </p>
              </div>
              <StatusBlock status={detailQuery.data.shipment.status} />
            </div>

            <div className="border-t border-b border-rule py-3 text-sm space-y-2">
              <p>
                <span className="font-label text-muted">From: </span>
                {detailQuery.data.shipment.sender.name}, {detailQuery.data.shipment.sender.city}{' '}
                <span className="tabular-nums">{detailQuery.data.shipment.sender.pincode}</span>
              </p>
              <p>
                <span className="font-label text-muted">To: </span>
                {detailQuery.data.shipment.receiver.name}, {detailQuery.data.shipment.receiver.city}{' '}
                <span className="tabular-nums">{detailQuery.data.shipment.receiver.pincode}</span>
              </p>
              <p>
                <span className="font-label text-muted">Parcel: </span>
                {detailQuery.data.shipment.parcel.description},{' '}
                <span className="tabular-nums">
                  {formatWeightKg(detailQuery.data.shipment.parcel.weightGrams)}
                </span>
              </p>
              <p>
                <Link to={`/shipments/${detailQuery.data.shipment.id}`} className="link-quiet">
                  Open full waybill
                </Link>
              </p>
            </div>

            {detailQuery.data.shipment.actions.canAssign ? (
              <div className="flex flex-col gap-3">
                <h3 className="font-label text-lg font-semibold">Assign a driver</h3>

                {driversQuery.isPending && <Skeleton className="h-24 w-full" />}

                {driversQuery.isSuccess && freeDrivers.length === 0 && (
                  <Notice tone="info">
                    <p>
                      All drivers are busy. A driver is free again after a delivery or a
                      cancellation.
                    </p>
                    <Link to="/admin/drivers" className="link-quiet mt-2 inline-block">
                      Open Drivers
                    </Link>
                  </Notice>
                )}

                {driversQuery.isSuccess && driversQuery.data.items.length > 0 && (
                  <fieldset className="divide-y divide-rule border border-rule">
                    <legend className="sr-only">Choose a driver</legend>
                    {driversQuery.data.items.map((driver) => {
                      const isCurrent = detailQuery.data.shipment.driver?.id === driver.id;
                      const isBusy = Boolean(driver.activeShipment);
                      const disabled = isBusy || isCurrent || assigning;
                      return (
                        <label
                          key={driver.id}
                          className={`flex items-start gap-3 p-3 text-sm ${disabled ? 'text-muted bg-ground/40' : 'cursor-pointer hover:bg-ground'}`}
                        >
                          <input
                            type="radio"
                            name="driverId"
                            value={driver.id}
                            disabled={disabled}
                            checked={selectedDriverId === driver.id}
                            onChange={() => setSelectedDriverId(driver.id)}
                            className="mt-1"
                          />
                          <span className="flex flex-col">
                            <span className="font-medium text-ink">{driver.name}</span>
                            <span className="tabular-nums text-muted">
                              {driver.vehicleType === 'BIKE' ? 'Bike' : 'Van'} · {driver.vehicleNumber}
                            </span>
                            {isBusy && driver.activeShipment && (
                              <span className="text-xs text-muted mt-1 tabular-nums">
                                {isCurrent
                                  ? 'Currently assigned'
                                  : `Busy with ${formatTrackingNumber(driver.activeShipment.trackingNumber)}`}
                              </span>
                            )}
                          </span>
                        </label>
                      );
                    })}
                  </fieldset>
                )}

                <Button
                  variant="main"
                  working={assigning}
                  workingLabel="Assigning…"
                  disabled={!selectedDriverId || assigning}
                  onClick={() => void handleAssign()}
                >
                  {!chosenDriver
                    ? 'Choose a driver'
                    : detailQuery.data.shipment.driver
                      ? `Change driver to ${chosenDriver.name}`
                      : `Assign ${chosenDriver.name}`}
                </Button>
              </div>
            ) : (
              <div className="text-sm text-muted space-y-1">
                <p>
                  Driver:{' '}
                  <span className="text-ink font-medium">
                    {detailQuery.data.shipment.driver?.name ?? 'None'}
                  </span>
                </p>
                <p>
                  {detailQuery.data.shipment.status === 'CANCELLED'
                    ? 'This shipment was cancelled, so no driver can be assigned.'
                    : detailQuery.data.shipment.status === 'DELIVERED'
                      ? 'This shipment was delivered, so the driver can no longer be changed.'
                      : 'The parcel was collected, so the driver can no longer be changed.'}
                </p>
              </div>
            )}
          </>
        )}
        </SidePanel>
      </div>
    </div>
  );
}
