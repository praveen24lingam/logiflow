import { addDays, istDayRange, toIstDateString } from '../../lib/dates.js';
import { Shipment, SHIPMENT_STATUSES, type ShipmentDoc, type ShipmentStatus } from '../../models/Shipment.js';
import { User, type UserDoc } from '../../models/User.js';
import { type CustomerSummary, type DriverSummary, toShipmentListItem } from '../shipments/shipmentMapper.js';

export async function getDashboardData(now: Date = new Date()) {
  const statusRows = await Shipment.aggregate<{ _id: ShipmentStatus; count: number }>([
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);

  const shipmentsByStatus: Record<ShipmentStatus, number> = {
    BOOKED: 0,
    ASSIGNED: 0,
    PICKED_UP: 0,
    IN_TRANSIT: 0,
    DELIVERED: 0,
    CANCELLED: 0,
  };
  for (const row of statusRows) {
    if ((SHIPMENT_STATUSES as readonly string[]).includes(row._id)) {
      shipmentsByStatus[row._id] = row.count;
    }
  }

  const delayedFilter = {
    status: { $nin: ['DELIVERED', 'CANCELLED'] as ShipmentStatus[] },
    expectedDeliveryAt: { $lt: now },
  };

  const [delayedTotal, delayedDocs] = await Promise.all([
    Shipment.countDocuments(delayedFilter),
    Shipment.find(delayedFilter)
      .sort({ expectedDeliveryAt: 1, _id: 1 })
      .limit(10)
      .lean<ShipmentDoc[]>(),
  ]);

  const userIds = new Set<string>();
  for (const doc of delayedDocs) {
    userIds.add(doc.customerId.toString());
    if (doc.driverId) userIds.add(doc.driverId.toString());
  }
  const users =
    userIds.size > 0
      ? await User.find({ _id: { $in: Array.from(userIds) } }).lean<UserDoc[]>()
      : [];

  const customers = new Map<string, CustomerSummary>();
  const drivers = new Map<string, DriverSummary>();
  for (const u of users) {
    const id = u._id.toString();
    customers.set(id, { id, name: u.name });
    if (u.role === 'DRIVER') {
      drivers.set(id, { id, name: u.name, vehicleNumber: u.vehicleNumber ?? '' });
    }
  }

  const delayedItems = delayedDocs.map((doc) => {
    const customer = customers.get(doc.customerId.toString()) ?? {
      id: doc.customerId.toString(),
      name: 'Customer',
    };
    const driver = doc.driverId ? (drivers.get(doc.driverId.toString()) ?? null) : null;
    return toShipmentListItem(doc, customer, driver, now);
  });

  // Always 14 IST calendar days, oldest to newest.
  const days: string[] = [];
  for (let offset = 13; offset >= 0; offset -= 1) {
    days.push(toIstDateString(addDays(now, -offset)));
  }
  const firstDayStart = istDayRange(days[0]).$gte ?? addDays(now, -14);

  const deliveryRows = await Shipment.aggregate<{ _id: string; count: number }>([
    { $match: { deliveredAt: { $gte: firstDayStart } } },
    {
      $group: {
        _id: {
          $dateToString: {
            date: '$deliveredAt',
            format: '%Y-%m-%d',
            timezone: 'Asia/Kolkata',
          },
        },
        count: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  const countByDay = new Map(deliveryRows.map((row) => [row._id, row.count]));
  const deliveriesPerDay = days.map((date) => ({
    date,
    count: countByDay.get(date) ?? 0,
  }));

  return {
    generatedAt: now.toISOString(),
    shipmentsByStatus,
    delayed: {
      total: delayedTotal,
      items: delayedItems,
    },
    deliveriesPerDay,
  };
}
