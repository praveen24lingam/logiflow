import type { ShipmentStatus, TrackingEvent } from '../api/types';
import { formatDateTimeIst, STATUS_LABELS, STATUS_ORDER } from '../lib/format';
import { StatusMark } from './StatusMark';

export interface RouteLineProps {
  status: ShipmentStatus;
  senderCity: string;
  receiverCity: string;
  events: TrackingEvent[];
}

export function RouteLine({ status, senderCity, receiverCity, events }: RouteLineProps) {
  const latestByStatus = new Map<ShipmentStatus, TrackingEvent>();
  let assignmentCount = 0;

  for (const event of events) {
    if (event.toStatus === 'ASSIGNED') {
      assignmentCount += 1;
    }
    latestByStatus.set(event.toStatus, event);
  }

  const stops: Array<{
    status: ShipmentStatus;
    kind: 'done' | 'now' | 'next';
    joined: boolean;
    event?: TrackingEvent;
  }> = [];

  if (status === 'CANCELLED') {
    for (const s of STATUS_ORDER) {
      const ev = latestByStatus.get(s);
      if (ev) {
        stops.push({ status: s, kind: 'done', joined: true, event: ev });
      }
    }
    stops.push({
      status: 'CANCELLED',
      kind: 'now',
      joined: false,
      event: latestByStatus.get('CANCELLED'),
    });
  } else {
    const activeIndex = STATUS_ORDER.indexOf(status);
    STATUS_ORDER.forEach((s, index) => {
      const kind = index < activeIndex ? 'done' : index === activeIndex ? 'now' : 'next';
      stops.push({
        status: s,
        kind,
        joined: index < activeIndex,
        event: latestByStatus.get(s),
      });
    });
  }

  return (
    <section className="waybill-route" aria-label="Route">
      <div className="route-cities" aria-hidden="true">
        <span>{senderCity}</span>
        <span>{receiverCity}</span>
      </div>
      <ol className="route-stops">
        {stops.map((stop) => {
          const classes = [
            'route-stop',
            stop.kind === 'done' ? 'route-stop-done' : '',
            stop.kind === 'now' ? 'route-stop-now' : '',
            stop.joined ? 'route-stop-joined' : '',
          ]
            .filter(Boolean)
            .join(' ');

          return (
            <li
              key={stop.status}
              data-s={stop.status}
              className={classes}
              aria-current={stop.kind === 'now' ? 'step' : undefined}
            >
              <span className="route-stop-mark">
                <StatusMark
                  status={stop.status}
                  outline={stop.kind === 'next'}
                  className="w-full h-full block"
                />
              </span>
              <span
                className={`block ${stop.kind === 'now' ? 'font-semibold text-lg' : stop.kind === 'done' ? 'font-medium text-ink' : 'font-medium text-muted'}`}
              >
                {STATUS_LABELS[stop.status]}
              </span>
              {stop.kind !== 'next' && stop.event && (
                <>
                  <span className="block text-sm text-muted tabular-nums">
                    {formatDateTimeIst(stop.event.createdAt)}
                  </span>
                  <span className="block text-sm text-muted">{stop.event.actor.name}</span>
                </>
              )}
            </li>
          );
        })}
      </ol>

      {assignmentCount > 1 && (
        <div className="mt-6 pt-4 border-t border-rule">
          <h2 className="font-label text-base font-medium text-muted mb-2">All changes</h2>
          <ul className="space-y-1 text-sm">
            {events.map((event) => (
              <li key={event.id} className="flex flex-wrap gap-x-3 text-ink">
                <span className="tabular-nums text-muted">
                  {formatDateTimeIst(event.createdAt)}
                </span>
                <span className="font-medium">
                  {STATUS_LABELS[event.toStatus]}
                  {event.driverName ? ` (${event.driverName})` : ''}
                </span>
                <span className="text-muted">{event.actor.name}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
