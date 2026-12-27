import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { withTransaction } from '../../db/withTransaction.js';
import { calculateExpectedDeliveryAt } from '../../lib/dates.js';
import { AppError } from '../../lib/errors.js';
import { generateTrackingNumber } from '../../lib/trackingNumber.js';
import type { SignedInUser } from '../../middleware/requireAuth.js';
import { AuditLog } from '../../models/AuditLog.js';
import { IdempotencyKey } from '../../models/IdempotencyKey.js';
import { Shipment, type ShipmentDoc } from '../../models/Shipment.js';
import { TrackingEvent, type TrackingEventDoc } from '../../models/TrackingEvent.js';
import { User, type UserDoc } from '../../models/User.js';
import {
  type CustomerSummary,
  type DriverSummary,
  type ShipmentDetailDto,
  type ShipmentListItemDto,
  toShipmentDetail,
  toShipmentListItem,
} from './shipmentMapper.js';
import { shipmentScope } from './shipmentScope.js';
import type { CreateShipmentInput, ListShipmentsQuery } from './shipments.schemas.js';

function isDuplicateKey(error: unknown, field: string): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const mongoErr = error as {
    code?: number;
    keyPattern?: Record<string, unknown>;
    message?: string;
  };
  if (mongoErr.code !== 11000) return false;
  if (mongoErr.keyPattern && field in mongoErr.keyPattern) return true;
  if (typeof mongoErr.message === 'string' && mongoErr.message.includes(field)) return true;
  return false;
}

function hashRequestBody(input: CreateShipmentInput): string {
  return crypto.createHash('sha256').update(JSON.stringify(input)).digest('hex');
}

function buildBooking(
  input: CreateShipmentInput,
  user: SignedInUser,
  isDemo: boolean,
  requestId: string,
) {
  const now = new Date();
  const shipmentId = new mongoose.Types.ObjectId();
  const trackingEventId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId(user.id);
  const trackingNumber = generateTrackingNumber();
  const expectedDeliveryAt = calculateExpectedDeliveryAt(
    now,
    input.sender.pincode,
    input.receiver.pincode,
  );

  const shipment: ShipmentDoc = {
    _id: shipmentId,
    trackingNumber,
    customerId: userId,
    sender: input.sender,
    receiver: input.receiver,
    receiverNameLower: input.receiver.name.toLowerCase(),
    parcel: input.parcel,
    status: 'BOOKED',
    driverId: null,
    expectedDeliveryAt,
    deliveredAt: null,
    isDemo,
    createdAt: now,
    updatedAt: now,
  };

  const trackingEvent: TrackingEventDoc = {
    _id: trackingEventId,
    shipmentId,
    fromStatus: null,
    toStatus: 'BOOKED',
    driverName: null,
    actor: {
      userId,
      role: user.role,
      name: user.name,
    },
    createdAt: now,
  };

  const auditLog = {
    action: 'SHIPMENT_BOOKED' as const,
    actor: {
      userId,
      role: user.role,
      name: user.name,
    },
    entityType: 'SHIPMENT' as const,
    entityId: shipmentId,
    entityLabel: trackingNumber,
    before: null,
    after: { status: 'BOOKED' },
    requestId,
    createdAt: now,
  };

  const response = toShipmentDetail(
    shipment,
    [trackingEvent],
    { id: user.id, name: user.name },
    null,
    user,
    now,
  );

  return { now, shipment, trackingEvent, auditLog, response };
}

export interface BookShipmentResult {
  status: number;
  body: ShipmentDetailDto;
  replayed: boolean;
}

export async function bookShipment(
  input: CreateShipmentInput,
  key: string,
  user: SignedInUser,
  requestId: string,
): Promise<BookShipmentResult> {
  const userDoc = await User.findById(user.id).lean<UserDoc>();
  if (!userDoc) {
    throw new AppError('UNAUTHENTICATED');
  }

  const userObjectId = new mongoose.Types.ObjectId(user.id);
  const requestHash = hashRequestBody(input);

  for (let attempt = 1; attempt <= 3; attempt++) {
    const booking = buildBooking(input, user, userDoc.isDemo, requestId);
    try {
      await withTransaction(async (session) => {
        // First write in the transaction: claims the idempotency key atomically.
        await IdempotencyKey.create(
          [
            {
              userId: userObjectId,
              key,
              requestHash,
              responseStatus: 201,
              responseBody: booking.response,
              createdAt: booking.now,
            },
          ],
          { session },
        );
        await Shipment.create([booking.shipment], { session, timestamps: false });
        await TrackingEvent.create([booking.trackingEvent], { session });
        await AuditLog.create([booking.auditLog], { session });
      });

      return { status: 201, body: booking.response, replayed: false };
    } catch (error) {
      if (isDuplicateKey(error, 'trackingNumber')) {
        continue;
      }
      if (!isDuplicateKey(error, 'key')) {
        throw error;
      }
      const saved = await IdempotencyKey.findOne({ userId: userObjectId, key }).lean();
      if (!saved) {
        continue;
      }
      if (saved.requestHash !== requestHash) {
        throw new AppError('IDEMPOTENCY_KEY_REUSED');
      }
      return {
        status: saved.responseStatus,
        body: saved.responseBody as ShipmentDetailDto,
        replayed: true,
      };
    }
  }

  throw new AppError('INTERNAL_ERROR');
}

async function loadPeopleMaps(shipments: ShipmentDoc[]): Promise<{
  customers: Map<string, CustomerSummary>;
  drivers: Map<string, DriverSummary>;
}> {
  const userIds = new Set<string>();
  for (const shipment of shipments) {
    userIds.add(shipment.customerId.toString());
    if (shipment.driverId) {
      userIds.add(shipment.driverId.toString());
    }
  }

  const users = await User.find({ _id: { $in: Array.from(userIds) } }).lean<UserDoc[]>();
  const customers = new Map<string, CustomerSummary>();
  const drivers = new Map<string, DriverSummary>();

  for (const u of users) {
    const id = u._id.toString();
    customers.set(id, { id, name: u.name });
    if (u.role === 'DRIVER') {
      drivers.set(id, {
        id,
        name: u.name,
        vehicleNumber: u.vehicleNumber ?? '',
      });
    }
  }

  return { customers, drivers };
}

export async function listShipments(
  query: ListShipmentsQuery,
  user: SignedInUser,
): Promise<{
  items: ShipmentListItemDto[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}> {
  const filter = { ...shipmentScope(user) };
  const skip = (query.page - 1) * query.limit;

  const [shipments, total] = await Promise.all([
    Shipment.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean<ShipmentDoc[]>(),
    Shipment.countDocuments(filter),
  ]);

  const { customers, drivers } = await loadPeopleMaps(shipments);
  const now = new Date();

  const items = shipments.map((shipment) => {
    const customer = customers.get(shipment.customerId.toString()) ?? {
      id: shipment.customerId.toString(),
      name: 'Customer',
    };
    const driver = shipment.driverId
      ? (drivers.get(shipment.driverId.toString()) ?? null)
      : null;
    return toShipmentListItem(shipment, customer, driver, now);
  });

  return {
    items,
    page: query.page,
    limit: query.limit,
    total,
    totalPages: Math.ceil(total / query.limit),
  };
}

export async function getShipmentById(
  shipmentId: string,
  user: SignedInUser,
): Promise<ShipmentDetailDto> {
  const objectId = new mongoose.Types.ObjectId(shipmentId);
  const shipment = await Shipment.findOne({
    _id: objectId,
    ...shipmentScope(user),
  }).lean<ShipmentDoc>();

  if (!shipment) {
    throw new AppError('SHIPMENT_NOT_FOUND');
  }

  const events = await TrackingEvent.find({ shipmentId: shipment._id })
    .sort({ createdAt: 1, _id: 1 })
    .lean<TrackingEventDoc[]>();

  const { customers, drivers } = await loadPeopleMaps([shipment]);
  const customer = customers.get(shipment.customerId.toString()) ?? {
    id: shipment.customerId.toString(),
    name: 'Customer',
  };
  const driver = shipment.driverId
    ? (drivers.get(shipment.driverId.toString()) ?? null)
    : null;

  return toShipmentDetail(shipment, events, customer, driver, user);
}
