import mongoose, { type InferSchemaType, Schema, type Types } from 'mongoose';

const idempotencyKeySchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, required: true, ref: 'User' },
    key: { type: String, required: true },
    requestHash: { type: String, required: true },
    responseStatus: { type: Number, required: true },
    responseBody: { type: Schema.Types.Mixed, required: true },
    createdAt: { type: Date, required: true, default: () => new Date() },
  },
  {
    collection: 'idempotencyKeys',
    timestamps: false,
    strict: 'throw',
  },
);

idempotencyKeySchema.index({ userId: 1, key: 1 }, { unique: true });
idempotencyKeySchema.index({ createdAt: 1 }, { expireAfterSeconds: 86400 });

export type IdempotencyKeyDoc = InferSchemaType<typeof idempotencyKeySchema> & {
  _id: Types.ObjectId;
};

export const IdempotencyKey = mongoose.model('IdempotencyKey', idempotencyKeySchema);
