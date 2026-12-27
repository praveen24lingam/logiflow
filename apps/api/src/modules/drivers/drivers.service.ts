import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { withTransaction } from '../../db/withTransaction.js';
import { AppError } from '../../lib/errors.js';
import type { SignedInUser } from '../../middleware/requireAuth.js';
import { AuditLog } from '../../models/AuditLog.js';
import { Shipment, type ShipmentDoc, type ShipmentStatus } from '../../models/Shipment.js';
import { User, type UserDoc, type VehicleType } from '../../models/User.js';
import { BCRYPT_COST } from '../auth/auth.service.js';
import type { CreateDriverInput, ListDriversQuery } from './drivers.schemas.js';

export interface DriverListItemDto {
  id: string;
  name: string;
  email: string;
  phone: string;
  vehicleType: VehicleType;
  vehicleNumber: string;
  activeShipment: {
    id: string;
    trackingNumber: string;
    status: ShipmentStatus;
  } | null;
  isDemo: boolean;
  createdAt: string;
}

function isDuplicateEmail(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const mongoErr = error as { code?: number; keyPattern?: Record<string, unknown> };
  return mongoErr.code === 11000 && Boolean(mongoErr.keyPattern && 'email' in mongoErr.keyPattern);
}

function toDriverDto(
  user: UserDoc,
  activeShipment: DriverListItemDto['activeShipment'],
): DriverListItemDto {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    phone: user.phone,
    vehicleType: user.vehicleType ?? 'BIKE',
    vehicleNumber: user.vehicleNumber ?? '',
    activeShipment,
    isDemo: user.isDemo,
    createdAt: user.createdAt.toISOString(),
  };
}

export async function listDrivers(query: ListDriversQuery): Promise<{
  items: DriverListItemDto[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}> {
  const filter: Record<string, unknown> = { role: 'DRIVER' };
  if (query.available === 'true') {
    filter.activeShipmentId = null;
  }

  const skip = (query.page - 1) * query.limit;

  // Null sorts before ObjectId in MongoDB ascending sort, so free drivers come first.
  const [drivers, total] = await Promise.all([
    User.find(filter)
      .sort({ activeShipmentId: 1, name: 1 })
      .skip(skip)
      .limit(query.limit)
      .lean<UserDoc[]>(),
    User.countDocuments(filter),
  ]);

  const activeIds = drivers
    .map((d) => d.activeShipmentId)
    .filter((id): id is mongoose.Types.ObjectId => Boolean(id));

  const activeShipments =
    activeIds.length > 0
      ? await Shipment.find({ _id: { $in: activeIds } })
          .select('trackingNumber status')
          .lean<Array<Pick<ShipmentDoc, '_id' | 'trackingNumber' | 'status'>>>()
      : [];

  const shipmentMap = new Map<string, DriverListItemDto['activeShipment']>();
  for (const s of activeShipments) {
    shipmentMap.set(s._id.toString(), {
      id: s._id.toString(),
      trackingNumber: s.trackingNumber,
      status: s.status,
    });
  }

  return {
    items: drivers.map((d) =>
      toDriverDto(d, d.activeShipmentId ? (shipmentMap.get(d.activeShipmentId.toString()) ?? null) : null),
    ),
    page: query.page,
    limit: query.limit,
    total,
    totalPages: Math.ceil(total / query.limit),
  };
}

export async function createDriver(
  input: CreateDriverInput,
  actor: SignedInUser,
  requestId: string,
): Promise<{ driver: DriverListItemDto }> {
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST);
  const now = new Date();
  const driverId = new mongoose.Types.ObjectId();

  let createdDriver: UserDoc | null = null;
  try {
    await withTransaction(async (session) => {
      const [created] = await User.create(
        [
          {
            _id: driverId,
            name: input.name,
            email: input.email,
            phone: input.phone,
            passwordHash,
            role: 'DRIVER',
            vehicleType: input.vehicleType,
            vehicleNumber: input.vehicleNumber,
            activeShipmentId: null,
            isDemo: false,
          },
        ],
        { session },
      );
      if (!created) throw new AppError('INTERNAL_ERROR');
      createdDriver = created.toObject() as unknown as UserDoc;

      await AuditLog.create(
        [
          {
            action: 'DRIVER_CREATED',
            actor: {
              userId: new mongoose.Types.ObjectId(actor.id),
              role: actor.role,
              name: actor.name,
            },
            entityType: 'USER',
            entityId: driverId,
            entityLabel: input.name,
            before: null,
            after: {
              name: input.name,
              email: input.email,
              vehicleType: input.vehicleType,
              vehicleNumber: input.vehicleNumber,
            },
            requestId,
            createdAt: now,
          },
        ],
        { session },
      );
    });
  } catch (err) {
    if (isDuplicateEmail(err)) {
      throw new AppError('EMAIL_TAKEN');
    }
    throw err;
  }

  if (!createdDriver) throw new AppError('INTERNAL_ERROR');
  return { driver: toDriverDto(createdDriver, null) };
}
