import mongoose, { type Model } from 'mongoose';
import { AuditLog } from '../models/AuditLog.js';
import { IdempotencyKey } from '../models/IdempotencyKey.js';
import { Notification } from '../models/Notification.js';
import { RefreshToken } from '../models/RefreshToken.js';
import { Shipment, shipmentValidator } from '../models/Shipment.js';
import { TrackingEvent } from '../models/TrackingEvent.js';
import { User, userValidator } from '../models/User.js';

interface CollectionSetup {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Mongoose Model generic variance across distinct document schemas
  model: Model<any>;
  validator?: Record<string, unknown>;
}

const COLLECTIONS: CollectionSetup[] = [
  { model: User, validator: userValidator },
  { model: Shipment, validator: shipmentValidator },
  { model: TrackingEvent },
  { model: AuditLog },
  { model: IdempotencyKey },
  { model: RefreshToken },
  { model: Notification },
];

export async function ensureDatabase(): Promise<void> {
  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('Cannot ensureDatabase: MongoDB is not connected.');
  }

  const existing = await db.listCollections({}, { nameOnly: true }).toArray();
  const existingNames = new Set(existing.map((c) => c.name));

  for (const { model, validator } of COLLECTIONS) {
    const name = model.collection.name;
    if (!existingNames.has(name)) {
      await db.createCollection(name, validator ? { validator } : {});
    } else if (validator) {
      await db.command({ collMod: name, validator });
    }
    await model.createIndexes();
  }
}
