import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { withTransaction } from '../../db/withTransaction.js';
import { buildShipmentEmail } from '../../email/templates.js';
import { calculateExpectedDeliveryAt, istDayRange } from '../../lib/dates.js';
import { AppError } from '../../lib/errors.js';
import { generateTrackingNumber } from '../../lib/trackingNumber.js';
import type { SignedInUser } from '../../middleware/requireAuth.js';
import { AuditLog } from '../../models/AuditLog.js';
import { IdempotencyKey } from '../../models/IdempotencyKey.js';
import { Notification } from '../../models/Notification.js';
import { Shipment, type ShipmentDoc } from '../../models/Shipment.js';
import { TrackingEvent, type TrackingEventDoc } from '../../models/TrackingEvent.js';
import { User, type UserDoc } from '../../models/User.js';
import { tryEnqueueEmail } from '../../queue/emailQueue.js';
import {
  type CustomerSummary,
  type DriverSummary,
  type ShipmentDetailDto,
  type ShipmentListItemDto,
  toShipmentDetail,
  toShipmentListItem,
} from './shipmentMapper.js';
import { shipmentScope } from './shipmentScope.js';
import type {
  AssignDriverInput,
  CreateShipmentInput,
  ListShipmentsQuery,
  UpdateStatusInput,
} from './shipments.schemas.js';
import { ACTIVE_STATUSES, ASSIGNABLE, CANCELLABLE, NEXT_STATUS } from './shipmentStatus.js';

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

function getEmailMaxAttempts(): number {
  const parsed = Number.parseInt(process.env.EMAIL_MAX_ATTEMPTS ?? '5', 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 5;
}

function buildBooking(
  input: CreateShipmentInput,
  user: SignedInUser,
  customerEmail: string,
  isDemo: boolean,
  requestId: string,
) {
  const now = new Date();
  const shipmentId = new mongoose.Types.ObjectId();
  const trackingEventId = new mongoose.Types.ObjectId();
  const notificationId = new mongoose.Types.ObjectId();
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

  const email = buildShipmentEmail({
    status: 'BOOKED',
    trackingNumber,
    customerName: user.name,
    receiverName: input.receiver.name,
    receiverCity: input.receiver.city,
  });

  const maxAttempts = getEmailMaxAttempts();
  const notification = {
    _id: notificationId,
    shipmentId,
    trackingNumber,
    type: email.type,
    toEmail: customerEmail,
    subject: email.subject,
    body: email.body,
    status: 'PENDING' as const,
    attempts: 0,
    maxAttempts,
    lockedUntil: null,
    lastError: null,
    deliveryMode: null,
    sentAt: null,
    isDemo,
  };

  const response = toShipmentDetail(
    shipment,
    [trackingEvent],
    { id: user.id, name: user.name },
    null,
    user,
    now,
  );

  return { now, shipment, trackingEvent, auditLog, notification, maxAttempts, response };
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
    const booking = buildBooking(input, user, userDoc.email, userDoc.isDemo, requestId);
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
        await Notification.create([booking.notification], { session });
      });

      await tryEnqueueEmail(booking.notification._id.toString(), booking.maxAttempts);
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

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildShipmentListFilter(
  query: ListShipmentsQuery,
  user: SignedInUser,
  now: Date = new Date(),
): Record<string, unknown> {
  if (query.driverId && user.role !== 'ADMIN') {
    throw new AppError('VALIDATION_ERROR', {
      details: [{ field: 'driverId', message: 'Only admins can filter by driver.' }],
    });
  }

  const filter: Record<string, unknown> = { ...shipmentScope(user) };

  if (query.status) {
    filter.status = query.status;
  }
  if (query.driverId) {
    filter.driverId = new mongoose.Types.ObjectId(query.driverId);
  }
  if (query.from || query.to) {
    filter.createdAt = istDayRange(query.from, query.to);
  }
  if (query.delayed === 'true') {
    filter.expectedDeliveryAt = { $lt: now };
    filter.status = query.status
      ? { $eq: query.status, $nin: ['DELIVERED', 'CANCELLED'] }
      : { $nin: ['DELIVERED', 'CANCELLED'] };
  }

  const text = query.q?.trim();
  if (text) {
    const code = text.replace(/\s+/g, '').toUpperCase();
    if (/^(LF)?\d+$/.test(code)) {
      const prefix = code.startsWith('LF') ? code : `LF${code}`;
      filter.trackingNumber = new RegExp(`^${prefix}`);
    } else {
      filter.receiverNameLower = new RegExp(`^${escapeRegex(text.toLowerCase())}`);
    }
  }

  return filter;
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
  const now = new Date();
  const filter = buildShipmentListFilter(query, user, now);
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

async function buildDetailForShipment(
  shipment: ShipmentDoc,
  user: SignedInUser,
): Promise<ShipmentDetailDto> {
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

function isOneActiveShipmentViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const mongoErr = error as { code?: number; message?: string };
  return (
    mongoErr.code === 11000 &&
    typeof mongoErr.message === 'string' &&
    mongoErr.message.includes('one_active_shipment_per_driver')
  );
}

function isActiveShipmentIdViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const mongoErr = error as { code?: number; message?: string };
  return (
    mongoErr.code === 11000 &&
    typeof mongoErr.message === 'string' &&
    mongoErr.message.includes('activeShipmentId')
  );
}

async function driverBusyOrNotFound(
  driverId: string,
  session: mongoose.ClientSession,
): Promise<AppError> {
  const existing = await User.findOne({ _id: driverId, role: 'DRIVER' })
    .session(session)
    .lean<UserDoc>();
  if (!existing) {
    return new AppError('DRIVER_NOT_FOUND');
  }
  return new AppError('DRIVER_BUSY');
}

async function shipmentChangedError(
  shipment: ShipmentDoc,
  session: mongoose.ClientSession,
): Promise<AppError> {
  let driverSummary: DriverSummary | null = null;
  if (shipment.driverId) {
    const driverDoc = await User.findById(shipment.driverId).session(session).lean<UserDoc>();
    if (driverDoc) {
      driverSummary = {
        id: driverDoc._id.toString(),
        name: driverDoc.name,
        vehicleNumber: driverDoc.vehicleNumber ?? '',
      };
    }
  }
  return new AppError('SHIPMENT_CHANGED', {
    details: {
      status: shipment.status,
      driver: driverSummary,
    },
  });
}

export async function assignDriver(
  shipmentId: string,
  input: AssignDriverInput,
  actor: SignedInUser,
  requestId: string,
): Promise<ShipmentDetailDto> {
  const shipmentObjectId = new mongoose.Types.ObjectId(shipmentId);
  const newDriverObjectId = new mongoose.Types.ObjectId(input.driverId);

  let updatedShipment: ShipmentDoc | null = null;
  let queuedNotification: { id: string; maxAttempts: number } | null = null;

  try {
    await withTransaction(async (session) => {
      const shipment = await Shipment.findById(shipmentObjectId)
        .session(session)
        .lean<ShipmentDoc>();
      if (!shipment) {
        throw new AppError('SHIPMENT_NOT_FOUND');
      }
      if (!ASSIGNABLE.includes(shipment.status)) {
        throw new AppError('INVALID_STATUS_TRANSITION', {
          details: { status: shipment.status },
        });
      }

      const currentDriverId = shipment.driverId?.toString() ?? null;
      if (currentDriverId !== input.expectedDriverId) {
        throw await shipmentChangedError(shipment, session);
      }

      // 1. Free the old driver first so the unique index on activeShipmentId stays satisfied.
      let oldDriverName: string | null = null;
      if (currentDriverId) {
        const oldDriver = await User.findOneAndUpdate(
          { _id: shipment.driverId, activeShipmentId: shipment._id },
          { $set: { activeShipmentId: null } },
          { session, returnDocument: 'before' },
        ).lean<UserDoc>();
        oldDriverName = oldDriver?.name ?? null;
      }

      // 2. Claim the new driver atomically, only if free.
      const newDriver = await User.findOneAndUpdate(
        { _id: newDriverObjectId, role: 'DRIVER', activeShipmentId: null },
        { $set: { activeShipmentId: shipment._id } },
        { session, returnDocument: 'after' },
      ).lean<UserDoc>();
      if (!newDriver) {
        throw await driverBusyOrNotFound(input.driverId, session);
      }

      // 3. Update the shipment only if it still matches what we read.
      const updated = await Shipment.findOneAndUpdate(
        {
          _id: shipment._id,
          status: shipment.status,
          driverId: shipment.driverId ?? null,
        },
        { $set: { driverId: newDriver._id, status: 'ASSIGNED' } },
        { session, returnDocument: 'after' },
      ).lean<ShipmentDoc>();
      if (!updated) {
        throw await shipmentChangedError(shipment, session);
      }
      updatedShipment = updated;

      const now = new Date();
      const actorDoc = {
        userId: new mongoose.Types.ObjectId(actor.id),
        role: actor.role,
        name: actor.name,
      };

      // 4. Write tracking event and audit log in the same transaction.
      await TrackingEvent.create(
        [
          {
            shipmentId: shipment._id,
            fromStatus: shipment.status,
            toStatus: 'ASSIGNED',
            driverName: newDriver.name,
            actor: actorDoc,
            createdAt: now,
          },
        ],
        { session },
      );

      const isReassign = currentDriverId !== null;
      await AuditLog.create(
        [
          {
            action: isReassign ? 'DRIVER_REASSIGNED' : 'DRIVER_ASSIGNED',
            actor: actorDoc,
            entityType: 'SHIPMENT',
            entityId: shipment._id,
            entityLabel: shipment.trackingNumber,
            before: isReassign
              ? { driverId: currentDriverId, driverName: oldDriverName }
              : { status: shipment.status, driverId: null },
            after: isReassign
              ? { driverId: newDriver._id.toString(), driverName: newDriver.name }
              : {
                  status: 'ASSIGNED',
                  driverId: newDriver._id.toString(),
                  driverName: newDriver.name,
                },
            requestId,
            createdAt: now,
          },
        ],
        { session },
      );

      // Only the initial assignment creates a notification; reassignments send no email.
      if (!isReassign) {
        const customerDoc = await User.findById(shipment.customerId)
          .session(session)
          .lean<UserDoc>();
        if (customerDoc) {
          const notificationId = new mongoose.Types.ObjectId();
          const email = buildShipmentEmail({
            status: 'ASSIGNED',
            trackingNumber: shipment.trackingNumber,
            customerName: customerDoc.name,
            receiverName: shipment.receiver.name,
            receiverCity: shipment.receiver.city,
            driverName: newDriver.name,
          });
          const maxAttempts = getEmailMaxAttempts();
          await Notification.create(
            [
              {
                _id: notificationId,
                shipmentId: shipment._id,
                trackingNumber: shipment.trackingNumber,
                type: email.type,
                toEmail: customerDoc.email,
                subject: email.subject,
                body: email.body,
                status: 'PENDING',
                attempts: 0,
                maxAttempts,
                lockedUntil: null,
                lastError: null,
                deliveryMode: null,
                sentAt: null,
                isDemo: shipment.isDemo,
              },
            ],
            { session },
          );
          queuedNotification = { id: notificationId.toString(), maxAttempts };
        }
      }
    });
  } catch (err) {
    if (isOneActiveShipmentViolation(err)) {
      throw new AppError('DRIVER_BUSY');
    }
    if (isActiveShipmentIdViolation(err)) {
      throw new AppError('SHIPMENT_CHANGED');
    }
    throw err;
  }

  if (queuedNotification !== null) {
    const n = queuedNotification as { id: string; maxAttempts: number };
    await tryEnqueueEmail(n.id, n.maxAttempts);
  }

  if (!updatedShipment) {
    throw new AppError('INTERNAL_ERROR');
  }
  return buildDetailForShipment(updatedShipment, actor);
}

export async function getCurrentDriverShipment(
  driver: SignedInUser,
): Promise<ShipmentDetailDto | { shipment: null; trackingEvents: [] }> {
  const shipment = await Shipment.findOne({
    ...shipmentScope(driver),
    status: { $in: ACTIVE_STATUSES },
  }).lean<ShipmentDoc>();

  if (!shipment) {
    return { shipment: null, trackingEvents: [] };
  }
  return buildDetailForShipment(shipment, driver);
}

export async function updateDriverShipmentStatus(
  shipmentId: string,
  input: UpdateStatusInput,
  driver: SignedInUser,
  requestId: string,
): Promise<ShipmentDetailDto> {
  const shipmentObjectId = new mongoose.Types.ObjectId(shipmentId);
  const driverObjectId = new mongoose.Types.ObjectId(driver.id);

  let resultShipment: ShipmentDoc | null = null;
  let queuedNotification: { id: string; maxAttempts: number } | null = null;

  await withTransaction(async (session) => {
    const shipment = await Shipment.findOne({
      _id: shipmentObjectId,
      ...shipmentScope(driver),
    })
      .session(session)
      .lean<ShipmentDoc>();

    if (!shipment) {
      throw new AppError('SHIPMENT_NOT_FOUND');
    }

    // Repeated request for the same status succeeds without writing a duplicate event.
    if (shipment.status === input.status) {
      resultShipment = shipment;
      return;
    }

    const allowedNext = NEXT_STATUS[shipment.status];
    if (allowedNext !== input.status) {
      throw new AppError('INVALID_STATUS_TRANSITION', {
        details: { status: shipment.status },
      });
    }

    const now = new Date();
    const updated = await Shipment.findOneAndUpdate(
      { _id: shipment._id, driverId: driverObjectId, status: shipment.status },
      {
        $set: {
          status: input.status,
          ...(input.status === 'DELIVERED' ? { deliveredAt: now } : {}),
        },
      },
      { session, returnDocument: 'after' },
    ).lean<ShipmentDoc>();

    if (!updated) {
      const latest = await Shipment.findOne({
        _id: shipment._id,
        ...shipmentScope(driver),
      })
        .session(session)
        .lean<ShipmentDoc>();
      throw new AppError('INVALID_STATUS_TRANSITION', {
        details: { status: latest?.status ?? shipment.status },
      });
    }

    if (input.status === 'DELIVERED') {
      await User.updateOne(
        { _id: driverObjectId, activeShipmentId: shipment._id },
        { $set: { activeShipmentId: null } },
        { session },
      );
    }

    const actorDoc = {
      userId: driverObjectId,
      role: driver.role,
      name: driver.name,
    };

    await TrackingEvent.create(
      [
        {
          shipmentId: shipment._id,
          fromStatus: shipment.status,
          toStatus: input.status,
          driverName: null,
          actor: actorDoc,
          createdAt: now,
        },
      ],
      { session },
    );

    await AuditLog.create(
      [
        {
          action: 'STATUS_CHANGED',
          actor: actorDoc,
          entityType: 'SHIPMENT',
          entityId: shipment._id,
          entityLabel: shipment.trackingNumber,
          before: { status: shipment.status },
          after: { status: input.status },
          requestId,
          createdAt: now,
        },
      ],
      { session },
    );

    const customerDoc = await User.findById(shipment.customerId)
      .session(session)
      .lean<UserDoc>();
    if (customerDoc) {
      const notificationId = new mongoose.Types.ObjectId();
      const email = buildShipmentEmail({
        status: input.status,
        trackingNumber: shipment.trackingNumber,
        customerName: customerDoc.name,
        receiverName: shipment.receiver.name,
        receiverCity: shipment.receiver.city,
      });
      const maxAttempts = getEmailMaxAttempts();
      await Notification.create(
        [
          {
            _id: notificationId,
            shipmentId: shipment._id,
            trackingNumber: shipment.trackingNumber,
            type: email.type,
            toEmail: customerDoc.email,
            subject: email.subject,
            body: email.body,
            status: 'PENDING',
            attempts: 0,
            maxAttempts,
            lockedUntil: null,
            lastError: null,
            deliveryMode: null,
            sentAt: null,
            isDemo: shipment.isDemo,
          },
        ],
        { session },
      );
      queuedNotification = { id: notificationId.toString(), maxAttempts };
    }

    resultShipment = updated;
  });

  if (queuedNotification !== null) {
    const n = queuedNotification as { id: string; maxAttempts: number };
    await tryEnqueueEmail(n.id, n.maxAttempts);
  }

  if (!resultShipment) {
    throw new AppError('INTERNAL_ERROR');
  }
  return buildDetailForShipment(resultShipment, driver);
}

export async function cancelCustomerShipment(
  shipmentId: string,
  customer: SignedInUser,
  requestId: string,
): Promise<ShipmentDetailDto> {
  const shipmentObjectId = new mongoose.Types.ObjectId(shipmentId);
  const customerObjectId = new mongoose.Types.ObjectId(customer.id);

  let resultShipment: ShipmentDoc | null = null;
  let queuedNotification: { id: string; maxAttempts: number } | null = null;

  await withTransaction(async (session) => {
    const shipment = await Shipment.findOne({
      _id: shipmentObjectId,
      ...shipmentScope(customer),
    })
      .session(session)
      .lean<ShipmentDoc>();

    if (!shipment) {
      throw new AppError('SHIPMENT_NOT_FOUND');
    }

    // Repeated cancel succeeds without writing a duplicate event.
    if (shipment.status === 'CANCELLED') {
      resultShipment = shipment;
      return;
    }

    if (!CANCELLABLE.includes(shipment.status)) {
      throw new AppError('INVALID_STATUS_TRANSITION', {
        details: { status: shipment.status },
      });
    }

    const updated = await Shipment.findOneAndUpdate(
      { _id: shipment._id, customerId: customerObjectId, status: shipment.status },
      { $set: { status: 'CANCELLED' } },
      { session, returnDocument: 'after' },
    ).lean<ShipmentDoc>();

    if (!updated) {
      const latest = await Shipment.findOne({
        _id: shipment._id,
        ...shipmentScope(customer),
      })
        .session(session)
        .lean<ShipmentDoc>();
      throw new AppError('INVALID_STATUS_TRANSITION', {
        details: { status: latest?.status ?? shipment.status },
      });
    }

    if (shipment.driverId) {
      await User.updateOne(
        { _id: shipment.driverId, activeShipmentId: shipment._id },
        { $set: { activeShipmentId: null } },
        { session },
      );
    }

    const now = new Date();
    const actorDoc = {
      userId: customerObjectId,
      role: customer.role,
      name: customer.name,
    };

    await TrackingEvent.create(
      [
        {
          shipmentId: shipment._id,
          fromStatus: shipment.status,
          toStatus: 'CANCELLED',
          driverName: null,
          actor: actorDoc,
          createdAt: now,
        },
      ],
      { session },
    );

    await AuditLog.create(
      [
        {
          action: 'SHIPMENT_CANCELLED',
          actor: actorDoc,
          entityType: 'SHIPMENT',
          entityId: shipment._id,
          entityLabel: shipment.trackingNumber,
          before: { status: shipment.status },
          after: { status: 'CANCELLED' },
          requestId,
          createdAt: now,
        },
      ],
      { session },
    );

    const customerDoc = await User.findById(shipment.customerId)
      .session(session)
      .lean<UserDoc>();
    if (customerDoc) {
      const notificationId = new mongoose.Types.ObjectId();
      const email = buildShipmentEmail({
        status: 'CANCELLED',
        trackingNumber: shipment.trackingNumber,
        customerName: customerDoc.name,
        receiverName: shipment.receiver.name,
        receiverCity: shipment.receiver.city,
      });
      const maxAttempts = getEmailMaxAttempts();
      await Notification.create(
        [
          {
            _id: notificationId,
            shipmentId: shipment._id,
            trackingNumber: shipment.trackingNumber,
            type: email.type,
            toEmail: customerDoc.email,
            subject: email.subject,
            body: email.body,
            status: 'PENDING',
            attempts: 0,
            maxAttempts,
            lockedUntil: null,
            lastError: null,
            deliveryMode: null,
            sentAt: null,
            isDemo: shipment.isDemo,
          },
        ],
        { session },
      );
      queuedNotification = { id: notificationId.toString(), maxAttempts };
    }

    resultShipment = updated;
  });

  if (queuedNotification !== null) {
    const n = queuedNotification as { id: string; maxAttempts: number };
    await tryEnqueueEmail(n.id, n.maxAttempts);
  }

  if (!resultShipment) {
    throw new AppError('INTERNAL_ERROR');
  }
  return buildDetailForShipment(resultShipment, customer);
}
