import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectTestDatabase, disconnectTestDatabase } from './testDb.js';

describe('MongoMemoryReplSet transactions', () => {
  beforeAll(async () => {
    await connectTestDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  it('opens a transaction and rolls back on error', async () => {
    const db = mongoose.connection.db;
    if (!db) throw new Error('Database not connected');

    await db.createCollection('checks');
    const col = db.collection('checks');

    const session = await mongoose.startSession();
    try {
      await expect(
        session.withTransaction(async () => {
          await col.insertOne({ marker: 'should-rollback' }, { session });
          throw new Error('force rollback');
        }),
      ).rejects.toThrow('force rollback');
    } finally {
      await session.endSession();
    }

    const count = await col.countDocuments();
    expect(count).toBe(0);
  });
});
