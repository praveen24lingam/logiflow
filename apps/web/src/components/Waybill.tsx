import type { ReactNode } from 'react';
import type { Shipment, TrackingEvent, UserRole } from '../api/types';
import { formatDateIst, formatPhone, formatWeightKg } from '../lib/format';
import { Barcode } from './Barcode';
import { RouteLine } from './RouteLine';
import { STATUS_TINT_CLASSES, StatusBlock } from './StatusBlock';
import { TrackingNumber } from './TrackingNumber';
import '../styles/waybill.css';

const COPY_NAME: Record<UserRole, string> = {
  CUSTOMER: 'Customer copy',
  ADMIN: 'Dispatch copy',
  DRIVER: 'Driver copy',
};

export interface WaybillProps {
  shipment: Shipment;
  trackingEvents: TrackingEvent[];
  viewerRole: UserRole;
  actions?: ReactNode;
  helpText?: string;
}

export function Waybill({
  shipment,
  trackingEvents,
  viewerRole,
  actions,
  helpText,
}: WaybillProps) {
  const dateLabel =
    shipment.status === 'DELIVERED'
      ? 'Delivered on'
      : shipment.status === 'CANCELLED'
        ? 'Cancelled on'
        : 'Expected by';

  const dateValue =
    shipment.status === 'DELIVERED' && shipment.deliveredAt
      ? formatDateIst(shipment.deliveredAt)
      : shipment.status === 'CANCELLED'
        ? formatDateIst(shipment.updatedAt)
        : formatDateIst(shipment.expectedDeliveryAt);

  return (
    <article className="waybill max-w-(--size-sheet) mx-auto">
      <div className="waybill-sheet">
        <div className="waybill-head">
          <span>Shipment waybill</span>
          <span>{COPY_NAME[viewerRole]}</span>
        </div>

        <div className="waybill-number">
          <p className="text-xs font-medium text-paper/70 mb-1">Tracking number</p>
          <h1 className="waybill-tracking">
            <TrackingNumber value={shipment.trackingNumber} />
          </h1>
        </div>

        <div className="waybill-code-mobile">
          <Barcode value={shipment.trackingNumber} />
        </div>

        <div className="waybill-ends">
          <section className="waybill-end" aria-label="From">
            <p className="font-label text-sm font-medium text-muted">From</p>
            <p className="text-lg font-medium">{shipment.sender.name}</p>
            <p>{shipment.sender.addressLine}</p>
            <p className="tabular-nums">{formatPhone(shipment.sender.phone)}</p>
            <p className="flex flex-wrap items-baseline gap-x-3 mt-2">
              <span className="font-label text-3xl font-semibold tabular-nums">
                {shipment.sender.pincode}
              </span>
              <span>
                {shipment.sender.city}, {shipment.sender.state}
              </span>
            </p>
          </section>

          <section className="waybill-end" aria-label="To">
            <p className="font-label text-sm font-medium text-muted">To</p>
            <p className="text-lg font-medium">{shipment.receiver.name}</p>
            <p>{shipment.receiver.addressLine}</p>
            <p className="tabular-nums">{formatPhone(shipment.receiver.phone)}</p>
            <p className="flex flex-wrap items-baseline gap-x-3 mt-2">
              <span className="font-label text-3xl font-semibold tabular-nums">
                {shipment.receiver.pincode}
              </span>
              <span>
                {shipment.receiver.city}, {shipment.receiver.state}
              </span>
            </p>
          </section>
        </div>

        <dl className="waybill-fields">
          <div>
            <dt className="font-label text-sm font-medium text-muted">Contents</dt>
            <dd>{shipment.parcel.description}</dd>
          </div>
          <div>
            <dt className="font-label text-sm font-medium text-muted">Weight</dt>
            <dd className="tabular-nums">{formatWeightKg(shipment.parcel.weightGrams)}</dd>
          </div>
          <div>
            <dt className="font-label text-sm font-medium text-muted">Driver</dt>
            <dd>{shipment.driver ? shipment.driver.name : 'Not assigned yet'}</dd>
          </div>
          <div>
            <dt className="font-label text-sm font-medium text-muted">Vehicle</dt>
            <dd className="tabular-nums">
              {shipment.driver ? shipment.driver.vehicleNumber : 'Not assigned yet'}
            </dd>
          </div>
        </dl>

        <RouteLine
          status={shipment.status}
          senderCity={shipment.sender.city}
          receiverCity={shipment.receiver.city}
          events={trackingEvents}
        />
      </div>

      <aside
        className={`waybill-stub ${STATUS_TINT_CLASSES[shipment.status]}`}
        aria-label="Status and actions"
      >
        <StatusBlock status={shipment.status} />

        <div className="p-4 lg:p-6 flex flex-col gap-4 lg:gap-6 flex-1">
          <div>
            <p className="font-label text-sm font-medium text-muted">{dateLabel}</p>
            <p className="font-label text-xl font-semibold tabular-nums">{dateValue}</p>
            {shipment.isDelayed && (
              <p className="text-sm font-medium text-danger">Delayed</p>
            )}
          </div>

          {actions && <div className="grid gap-2 print:hidden">{actions}</div>}
          {helpText && <p className="text-sm text-muted print:hidden">{helpText}</p>}

          <div className="waybill-code-desktop mt-auto bg-paper p-2 border border-rule">
            <Barcode value={shipment.trackingNumber} />
          </div>
        </div>
      </aside>
    </article>
  );
}
