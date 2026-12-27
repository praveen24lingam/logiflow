import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../db/connect.js';
import { ensureDatabase } from '../db/ensureDatabase.js';
import { User } from '../models/User.js';
import { BCRYPT_COST } from '../modules/auth/auth.service.js';

export interface AdminSeedInput {
  name: string;
  email: string;
  password: string;
}

export async function ensureAdminUser(input: AdminSeedInput): Promise<boolean> {
  const email = input.email.trim().toLowerCase();
  const existing = await User.findOne({ email }).lean();
  if (existing) {
    return false;
  }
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

async function main(): Promise<void> {
  const mongoUri = process.env.MONGODB_URI;
  const adminName = process.env.ADMIN_NAME;
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;

  if (!mongoUri) throw new Error('MONGODB_URI is required');
  if (!adminName || !adminEmail || !adminPassword) {
    throw new Error('ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD are required');
  }

  await connectDatabase(mongoUri);
  await ensureDatabase();

  const created = await ensureAdminUser({
    name: adminName,
    email: adminEmail,
    password: adminPassword,
  });

  console.log(created ? 'Created admin user.' : 'Admin user already exists.');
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
