import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../db/connect.js';
import { ensureDatabase } from '../db/ensureDatabase.js';
import { AuditLog } from '../models/AuditLog.js';
import { IdempotencyKey } from '../models/IdempotencyKey.js';
import { Notification } from '../models/Notification.js';
import { RefreshToken } from '../models/RefreshToken.js';
import { Shipment } from '../models/Shipment.js';
import { TrackingEvent } from '../models/TrackingEvent.js';
import { User } from '../models/User.js';
import { ensureAdminUser, seedDemoData } from './seed.js';

export function parseConfirmFlag(argv: string[]): string | null {
  const index = argv.indexOf('--confirm');
  if (index === -1) return null;
  const value = argv[index + 1];
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export async function resetDatabase(confirmDbName: string | null): Promise<boolean> {
  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('Database is not connected.');
  }
  const actualName = db.databaseName;
  if (!confirmDbName || confirmDbName !== actualName) {
    throw new Error(
      `Refusing to reset: pass --confirm ${actualName} to confirm deleting all data.`,
    );
  }

  await Promise.all([
    Notification.deleteMany({}),
    RefreshToken.deleteMany({}),
    IdempotencyKey.deleteMany({}),
    AuditLog.deleteMany({}),
    TrackingEvent.deleteMany({}),
    Shipment.deleteMany({}),
    User.deleteMany({}),
  ]);

  return true;
}

async function main(): Promise<void> {
  const mongoUri = process.env.MONGODB_URI;
  const adminName = process.env.ADMIN_NAME;
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;
  const demoPassword = process.env.DEMO_PASSWORD;

  if (!mongoUri) throw new Error('MONGODB_URI is required');
  if (!adminName || !adminEmail || !adminPassword || !demoPassword) {
    throw new Error('ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD, and DEMO_PASSWORD are required');
  }

  await connectDatabase(mongoUri);
  await ensureDatabase();

  const confirm = parseConfirmFlag(process.argv.slice(2));
  await resetDatabase(confirm);

  await ensureAdminUser({
    name: adminName,
    email: adminEmail,
    password: adminPassword,
  });
  const demo = await seedDemoData(demoPassword);

  console.log(`Database reset and re-seeded (${demo.createdDemoShipments} demo shipments).`);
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
