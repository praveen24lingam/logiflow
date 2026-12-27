import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../db/connect.js';
import { ensureDatabase } from '../db/ensureDatabase.js';
import { buildShipmentEmail } from '../email/templates.js';
import { calculateExpectedDeliveryAt } from '../lib/dates.js';
import { AuditLog } from '../models/AuditLog.js';
import { Notification } from '../models/Notification.js';
import { Shipment, type ShipmentStatus } from '../models/Shipment.js';
import { TrackingEvent } from '../models/TrackingEvent.js';
import { User, type UserDoc, type VehicleType } from '../models/User.js';
import { BCRYPT_COST } from '../modules/auth/auth.service.js';

export interface AdminSeedInput {
  name: string;
  email: string;
  password: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

const CITIES = [
  { city: 'Bengaluru', state: 'Karnataka', pincode: '560034', address: '14, 5th Cross, Koramangala 4th Block' },
  { city: 'Pune', state: 'Maharashtra', pincode: '411038', address: 'Flat 302, Sahyadri Apartments, Paud Road' },
  { city: 'Mumbai', state: 'Maharashtra', pincode: '400050', address: '22, Pali Hill Road, Bandra West' },
  { city: 'Chennai', state: 'Tamil Nadu', pincode: '600004', address: '8, Luz Church Road, Mylapore' },
  { city: 'Hyderabad', state: 'Telangana', pincode: '500034', address: 'Plot 45, Road No 12, Banjara Hills' },
  { city: 'Mysuru', state: 'Karnataka', pincode: '570001', address: '19, Devaraja Urs Road' },
  { city: 'Hubballi', state: 'Karnataka', pincode: '580020', address: '7, Station Road, Deshpande Nagar' },
  { city: 'Jaipur', state: 'Rajasthan', pincode: '302001', address: '11, Mirza Ismail Road' },
  { city: 'Kochi', state: 'Kerala', pincode: '682016', address: '54, MG Road, Ernakulam' },
  { city: 'Ahmedabad', state: 'Gujarat', pincode: '380009', address: '31, CG Road, Navrangpura' },
] as const;

const PARCEL_ITEMS = [
  { description: 'Cotton sarees', weightGrams: 2400 },
  { description: 'Textbooks', weightGrams: 3100 },
  { description: 'Stainless steel tiffin box', weightGrams: 1200 },
  { description: 'Coffee beans', weightGrams: 1000 },
  { description: 'Documents folder', weightGrams: 400 },
  { description: 'Handloom bedsheet', weightGrams: 1800 },
  { description: 'Brass lamp', weightGrams: 2700 },
  { description: 'Electronics accessories', weightGrams: 850 },
] as const;

const RECEIVER_NAMES = [
  'Vikram Deshmukh',
  'Meera Iyer',
  'Rohan Kulkarni',
  'Sneha Patel',
  'Arjun Menon',
  'Kavita Joshi',
  'Nikhil Sharma',
  'Deepa Subramanian',
  'Siddharth Verma',
  'Pooja Nair',
] as const;

const DEMO_CUSTOMERS = [
  { name: 'Ananya Rao', email: 'customer@logiflow.example', phone: '5555010421' },
  { name: 'Farhan Ali', email: 'farhan@logiflow.example', phone: '5555010422' },
  { name: 'Lakshmi Menon', email: 'lakshmi@logiflow.example', phone: '5555010423' },
  { name: 'Raghav Gupta', email: 'raghav@logiflow.example', phone: '5555010424' },
  { name: 'Shreya Chatterjee', email: 'shreya@logiflow.example', phone: '5555010425' },
  { name: 'Karan Malhotra', email: 'karan@logiflow.example', phone: '5555010426' },
] as const;

const DEMO_DRIVERS: ReadonlyArray<{
  name: string;
  email: string;
  phone: string;
  vehicleType: VehicleType;
  vehicleNumber: string;
}> = [
  { name: 'Imran Shaikh', email: 'driver@logiflow.example', phone: '5555020001', vehicleType: 'BIKE', vehicleNumber: 'KA 05 ZZ 0412' },
  { name: 'Sunita Pawar', email: 'sunita@logiflow.example', phone: '5555020002', vehicleType: 'VAN', vehicleNumber: 'MH 12 ZZ 0815' },
  { name: 'Suresh Gowda', email: 'suresh@logiflow.example', phone: '5555020003', vehicleType: 'BIKE', vehicleNumber: 'KA 01 ZZ 0234' },
  { name: 'Deepak Yadav', email: 'deepak@logiflow.example', phone: '5555020004', vehicleType: 'VAN', vehicleNumber: 'DL 04 ZZ 0567' },
  { name: 'Meenakshi Pillai', email: 'meenakshi@logiflow.example', phone: '5555020005', vehicleType: 'BIKE', vehicleNumber: 'KL 07 ZZ 0621' },
  { name: 'Ajay Rathore', email: 'ajay@logiflow.example', phone: '5555020006', vehicleType: 'VAN', vehicleNumber: 'RJ 14 ZZ 0711' },
  { name: 'Naveen Reddy', email: 'naveen@logiflow.example', phone: '5555020007', vehicleType: 'BIKE', vehicleNumber: 'TS 09 ZZ 0912' },
  { name: 'Fatima Begum', email: 'fatima@logiflow.example', phone: '5555020008', vehicleType: 'VAN', vehicleNumber: 'TN 01 ZZ 0345' },
];

export async function ensureAdminUser(input: AdminSeedInput): Promise<boolean> {
  const email = input.email.trim().toLowerCase();
  const existing = await User.findOne({ email }).lean();
  if (existing) return false;

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST);
  await User.create({
    name: input.name.trim(),
    email,
    phone: '5555000000',
    passwordHash,
    role: 'ADMIN',
    isDemo: false,
  });
  return true;
}

async function ensureDemoUser(doc: {
  name: string;
  email: string;
  phone: string;
  passwordHash: string;
  role: 'CUSTOMER' | 'ADMIN' | 'DRIVER';
  vehicleType?: VehicleType;
  vehicleNumber?: string;
}): Promise<UserDoc> {
  const existing = await User.findOne({ email: doc.email }).lean<UserDoc>();
  if (existing) return existing;

  const created = await User.create({
    name: doc.name,
    email: doc.email,
    phone: doc.phone,
    passwordHash: doc.passwordHash,
    role: doc.role,
    ...(doc.role === 'DRIVER'
      ? {
          vehicleType: doc.vehicleType,
          vehicleNumber: doc.vehicleNumber,
          activeShipmentId: null,
        }
      : {}),
    isDemo: true,
  });
  return created.toObject() as unknown as UserDoc;
}

export interface SeedDemoResult {
  createdDemoShipments: number;
}

export async function seedDemoData(
  demoPassword: string,
  now: Date = new Date(),
): Promise<SeedDemoResult> {
  const passwordHash = await bcrypt.hash(demoPassword, BCRYPT_COST);

  const demoAdmin = await ensureDemoUser({
    name: 'Priya Nair',
    email: 'admin@logiflow.example',
    phone: '5555000011',
    passwordHash,
    role: 'ADMIN',
  });

  const customers: UserDoc[] = [];
  for (const c of DEMO_CUSTOMERS) {
    customers.push(
      await ensureDemoUser({
        ...c,
        passwordHash,
        role: 'CUSTOMER',
      }),
    );
  }

  const drivers: UserDoc[] = [];
  for (const d of DEMO_DRIVERS) {
    drivers.push(
      await ensureDemoUser({
        ...d,
        passwordHash,
        role: 'DRIVER',
      }),
    );
  }

  const existingDemoCount = await Shipment.countDocuments({ isDemo: true });
  if (existingDemoCount > 0) {
    return { createdDemoShipments: 0 };
  }

  // Exact status plan (total 120):
  // 10 BOOKED (4 delayed), 2 ASSIGNED, 1 PICKED_UP, 2 IN_TRANSIT (1 delayed), 95 DELIVERED, 10 CANCELLED
  interface ShipmentPlan {
    status: ShipmentStatus;
    delayed: boolean;
    customerIndex: number;
    driverIndex: number | null;
    daysAgo: number;
  }

  const plans: ShipmentPlan[] = [];

  // Demo customer (index 0) gets 14 shipments with at least 1 in each status.
  // Demo driver (index 0) holds 1 ASSIGNED shipment.
  plans.push({ status: 'BOOKED', delayed: true, customerIndex: 0, driverIndex: null, daysAgo: 8 });
  plans.push({ status: 'BOOKED', delayed: false, customerIndex: 0, driverIndex: null, daysAgo: 0 });
  plans.push({ status: 'ASSIGNED', delayed: false, customerIndex: 0, driverIndex: 0, daysAgo: 1 });
  plans.push({ status: 'PICKED_UP', delayed: false, customerIndex: 0, driverIndex: 1, daysAgo: 1 });
  plans.push({ status: 'IN_TRANSIT', delayed: true, customerIndex: 0, driverIndex: 2, daysAgo: 9 });
  plans.push({ status: 'CANCELLED', delayed: false, customerIndex: 0, driverIndex: 5, daysAgo: 4 });
  for (let i = 0; i < 8; i++) {
    plans.push({
      status: 'DELIVERED',
      delayed: false,
      customerIndex: 0,
      driverIndex: (i % drivers.length),
      daysAgo: 2 + i * 2,
    });
  }

  // Remaining 8 BOOKED (3 delayed + 5 on time)
  for (let i = 0; i < 8; i++) {
    plans.push({
      status: 'BOOKED',
      delayed: i < 3,
      customerIndex: 1 + (i % 5),
      driverIndex: null,
      daysAgo: i < 3 ? 8 + i : i % 2,
    });
  }

  // Remaining 1 ASSIGNED (driver 3)
  plans.push({ status: 'ASSIGNED', delayed: false, customerIndex: 2, driverIndex: 3, daysAgo: 1 });

  // Remaining 1 IN_TRANSIT (driver 4)
  plans.push({ status: 'IN_TRANSIT', delayed: false, customerIndex: 3, driverIndex: 4, daysAgo: 2 });

  // Remaining 9 CANCELLED
  for (let i = 0; i < 9; i++) {
    plans.push({
      status: 'CANCELLED',
      delayed: false,
      customerIndex: 1 + (i % 5),
      driverIndex: i % 2 === 0 ? 5 + (i % 3) : null,
      daysAgo: 3 + i * 2,
    });
  }

  // Remaining 87 DELIVERED (spread across the last 28 days so the 14-day chart is populated)
  for (let i = 0; i < 87; i++) {
    plans.push({
      status: 'DELIVERED',
      delayed: false,
      customerIndex: 1 + (i % 5),
      driverIndex: i % drivers.length,
      daysAgo: 1 + (i % 26),
    });
  }

  const requestId = 'seed';

  for (let i = 0; i < plans.length; i++) {
    const plan = plans[i]!;
    const customer = customers[plan.customerIndex]!;
    const driver = plan.driverIndex !== null ? drivers[plan.driverIndex]! : null;
    const senderCity = CITIES[i % CITIES.length]!;
    const receiverCity = CITIES[(i + 3) % CITIES.length]!;
    const parcel = PARCEL_ITEMS[i % PARCEL_ITEMS.length]!;
    const receiverName = RECEIVER_NAMES[i % RECEIVER_NAMES.length]!;

    const trackingNumber = `LF${String(4800000000 + i * 13791).padStart(10, '0')}`;
    const createdAt = new Date(now.getTime() - plan.daysAgo * DAY_MS - (i % 6) * HOUR_MS);
    const expectedDeliveryAt = plan.delayed
      ? new Date(now.getTime() - 2 * DAY_MS)
      : calculateExpectedDeliveryAt(createdAt, senderCity.pincode, receiverCity.pincode);

    const shipmentId = new mongoose.Types.ObjectId();
    const isFinalDelivered = plan.status === 'DELIVERED';
    const deliveredAt = isFinalDelivered
      ? new Date(Math.min(now.getTime() - HOUR_MS, createdAt.getTime() + 18 * HOUR_MS))
      : null;

    await Shipment.create({
      _id: shipmentId,
      trackingNumber,
      customerId: customer._id,
      sender: {
        name: customer.name,
        phone: customer.phone,
        addressLine: senderCity.address,
        city: senderCity.city,
        state: senderCity.state,
        pincode: senderCity.pincode,
      },
      receiver: {
        name: receiverName,
        phone: `555503${String(1000 + i).padStart(4, '0')}`,
        addressLine: receiverCity.address,
        city: receiverCity.city,
        state: receiverCity.state,
        pincode: receiverCity.pincode,
      },
      receiverNameLower: receiverName.toLowerCase(),
      parcel: {
        description: parcel.description,
        weightGrams: parcel.weightGrams,
      },
      status: plan.status,
      driverId: driver ? driver._id : null,
      expectedDeliveryAt,
      deliveredAt,
      isDemo: true,
      createdAt,
      updatedAt: deliveredAt ?? createdAt,
    });

    if (
      driver &&
      (plan.status === 'ASSIGNED' || plan.status === 'PICKED_UP' || plan.status === 'IN_TRANSIT')
    ) {
      await User.updateOne(
        { _id: driver._id },
        { $set: { activeShipmentId: shipmentId } },
      );
    }

    const customerActor = { userId: customer._id, role: 'CUSTOMER' as const, name: customer.name };
    const adminActor = { userId: demoAdmin._id, role: 'ADMIN' as const, name: demoAdmin.name };

    // Tracking events + audit logs
    let cursor = createdAt.getTime();
    await TrackingEvent.create({
      shipmentId,
      fromStatus: null,
      toStatus: 'BOOKED',
      driverName: null,
      actor: customerActor,
      createdAt: new Date(cursor),
    });
    await AuditLog.create({
      action: 'SHIPMENT_BOOKED',
      actor: customerActor,
      entityType: 'SHIPMENT',
      entityId: shipmentId,
      entityLabel: trackingNumber,
      before: null,
      after: { status: 'BOOKED' },
      requestId,
      createdAt: new Date(cursor),
    });

    const addAssigned =
      driver &&
      plan.status !== 'BOOKED';
    if (addAssigned) {
      cursor += HOUR_MS;
      await TrackingEvent.create({
        shipmentId,
        fromStatus: 'BOOKED',
        toStatus: 'ASSIGNED',
        driverName: driver.name,
        actor: adminActor,
        createdAt: new Date(cursor),
      });
      await AuditLog.create({
        action: 'DRIVER_ASSIGNED',
        actor: adminActor,
        entityType: 'SHIPMENT',
        entityId: shipmentId,
        entityLabel: trackingNumber,
        before: { status: 'BOOKED', driverId: null },
        after: { status: 'ASSIGNED', driverId: driver._id.toString(), driverName: driver.name },
        requestId,
        createdAt: new Date(cursor),
      });
    }

    if (plan.status === 'CANCELLED') {
      const fromStatus: ShipmentStatus = driver ? 'ASSIGNED' : 'BOOKED';
      cursor += HOUR_MS;
      await TrackingEvent.create({
        shipmentId,
        fromStatus,
        toStatus: 'CANCELLED',
        driverName: null,
        actor: customerActor,
        createdAt: new Date(cursor),
      });
      await AuditLog.create({
        action: 'SHIPMENT_CANCELLED',
        actor: customerActor,
        entityType: 'SHIPMENT',
        entityId: shipmentId,
        entityLabel: trackingNumber,
        before: { status: fromStatus },
        after: { status: 'CANCELLED' },
        requestId,
        createdAt: new Date(cursor),
      });
      continue;
    }

    if (driver && (plan.status === 'PICKED_UP' || plan.status === 'IN_TRANSIT' || plan.status === 'DELIVERED')) {
      const driverActor = { userId: driver._id, role: 'DRIVER' as const, name: driver.name };
      cursor += 2 * HOUR_MS;
      await TrackingEvent.create({
        shipmentId,
        fromStatus: 'ASSIGNED',
        toStatus: 'PICKED_UP',
        driverName: null,
        actor: driverActor,
        createdAt: new Date(cursor),
      });
      await AuditLog.create({
        action: 'STATUS_CHANGED',
        actor: driverActor,
        entityType: 'SHIPMENT',
        entityId: shipmentId,
        entityLabel: trackingNumber,
        before: { status: 'ASSIGNED' },
        after: { status: 'PICKED_UP' },
        requestId,
        createdAt: new Date(cursor),
      });

      if (plan.status === 'IN_TRANSIT' || plan.status === 'DELIVERED') {
        cursor += 4 * HOUR_MS;
        await TrackingEvent.create({
          shipmentId,
          fromStatus: 'PICKED_UP',
          toStatus: 'IN_TRANSIT',
          driverName: null,
          actor: driverActor,
          createdAt: new Date(cursor),
        });
        await AuditLog.create({
          action: 'STATUS_CHANGED',
          actor: driverActor,
          entityType: 'SHIPMENT',
          entityId: shipmentId,
          entityLabel: trackingNumber,
          before: { status: 'PICKED_UP' },
          after: { status: 'IN_TRANSIT' },
          requestId,
          createdAt: new Date(cursor),
        });
      }

      if (plan.status === 'DELIVERED' && deliveredAt) {
        await TrackingEvent.create({
          shipmentId,
          fromStatus: 'IN_TRANSIT',
          toStatus: 'DELIVERED',
          driverName: null,
          actor: driverActor,
          createdAt: deliveredAt,
        });
        await AuditLog.create({
          action: 'STATUS_CHANGED',
          actor: driverActor,
          entityType: 'SHIPMENT',
          entityId: shipmentId,
          entityLabel: trackingNumber,
          before: { status: 'IN_TRANSIT' },
          after: { status: 'DELIVERED' },
          requestId,
          createdAt: deliveredAt,
        });
      }
    }
  }

  // Version 2: seed demo notifications for shipments of the last 3 days (3 FAILED, rest SENT DEMO).
  const threeDaysAgo = new Date(now.getTime() - 3 * DAY_MS);
  const recentShipments = await Shipment.find({
    isDemo: true,
    createdAt: { $gte: threeDaysAgo },
  })
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();

  const customerById = new Map(customers.map((c) => [c._id.toString(), c]));
  const existingNotifs = await Notification.countDocuments({ isDemo: true });

  if (existingNotifs === 0) {
    for (let i = 0; i < recentShipments.length; i++) {
      const s = recentShipments[i]!;
      const c = customerById.get(s.customerId.toString());
      if (!c) continue;
      const email = buildShipmentEmail({
        status: s.status,
        trackingNumber: s.trackingNumber,
        customerName: c.name,
        receiverName: s.receiver.name,
        receiverCity: s.receiver.city,
      });
      const isFailed = i < 3;
      await Notification.create({
        shipmentId: s._id,
        trackingNumber: s.trackingNumber,
        type: email.type,
        toEmail: c.email,
        subject: email.subject,
        body: email.body,
        status: isFailed ? 'FAILED' : 'SENT',
        attempts: isFailed ? 5 : 1,
        maxAttempts: 5,
        lockedUntil: null,
        lastError: isFailed ? 'Demo: the email provider did not answer' : null,
        deliveryMode: isFailed ? null : 'DEMO',
        sentAt: isFailed ? null : s.createdAt,
        isDemo: true,
        createdAt: s.createdAt,
        updatedAt: s.createdAt,
      });
    }
  }

  return { createdDemoShipments: plans.length };
}

async function main(): Promise<void> {
  const mongoUri = process.env.MONGODB_URI;
  const adminName = process.env.ADMIN_NAME;
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;
  const demoPassword = process.env.DEMO_PASSWORD;

  if (!mongoUri) throw new Error('MONGODB_URI is required');
  if (!adminName || !adminEmail || !adminPassword) {
    throw new Error('ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD are required');
  }
  if (!demoPassword) {
    throw new Error('DEMO_PASSWORD is required');
  }

  await connectDatabase(mongoUri);
  await ensureDatabase();

  const adminCreated = await ensureAdminUser({
    name: adminName,
    email: adminEmail,
    password: adminPassword,
  });
  const demo = await seedDemoData(demoPassword);

  console.log(
    `Seed finished: adminCreated=${adminCreated}, demoShipmentsCreated=${demo.createdDemoShipments}`,
  );
  await disconnectDatabase();
}

const isDirectRun =
  process.argv[1] !== undefined && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'));

if (isDirectRun) {
  main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
