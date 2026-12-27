import mongoose, { type InferSchemaType, Schema, type Types } from 'mongoose';
import { SHIPMENT_STATUSES } from './Shipment.js';
import { USER_ROLES } from './User.js';

const actorSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, required: true },
    role: { type: String, required: true, enum: USER_ROLES },
    name: { type: String, required: true },
  },
  { _id: false, strict: 'throw' },
);

const trackingEventSchema = new Schema(
  {
    shipmentId: { type: Schema.Types.ObjectId, required: true, ref: 'Shipment' },
    fromStatus: { type: String, enum: SHIPMENT_STATUSES, default: null },
    toStatus: { type: String, required: true, enum: SHIPMENT_STATUSES },
    driverName: { type: String, default: null },
    actor: { type: actorSchema, required: true },
    createdAt: { type: Date, required: true, default: () => new Date() },
  },
  {
    collection: 'trackingEvents',
    timestamps: false,
    strict: 'throw',
  },
);

trackingEventSchema.index({ shipmentId: 1, createdAt: 1, _id: 1 });

export type TrackingEventDoc = InferSchemaType<typeof trackingEventSchema> & {
  _id: Types.ObjectId;
};

export const TrackingEvent = mongoose.model('TrackingEvent', trackingEventSchema);
