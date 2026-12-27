import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { inject } from 'vitest';

export async function connectTestDatabase(): Promise<{ dbName: string; uri: string }> {
  const baseUri = inject('mongoUri');
  const dbName = `logiflow_test_${crypto.randomBytes(6).toString('hex')}`;
  const url = new URL(baseUri);
  url.pathname = `/${dbName}`;
  const uri = url.toString();

  await mongoose.connect(uri, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 5000,
    autoIndex: false,
    autoCreate: false,
  });

  return { dbName, uri };
}

export async function disconnectTestDatabase(): Promise<void> {
  if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
    await mongoose.connection.db.dropDatabase();
  }
  await mongoose.disconnect();
}
