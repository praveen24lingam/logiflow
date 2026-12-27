import mongoose, { type InferSchemaType, Schema, type Types } from 'mongoose';

export const NOTIFICATION_STATUSES = ['PENDING', 'SENT', 'FAILED'] as const;
export type NotificationStatus = (typeof NOTIFICATION_STATUSES)[number];

export const NOTIFICATION_TYPES = [
  'SHIPMENT_BOOKED',
  'SHIPMENT_ASSIGNED',
  'SHIPMENT_PICKED_UP',
  'SHIPMENT_IN_TRANSIT',
  'SHIPMENT_DELIVERED',
  'SHIPMENT_CANCELLED',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const DELIVERY_MODES = ['REAL', 'DEMO'] as const;
export type DeliveryMode = (typeof DELIVERY_MODES)[number];

const notificationSchema = new Schema(
  {
    shipmentId: { type: Schema.Types.ObjectId, required: true, ref: 'Shipment' },
    trackingNumber: { type: String, required: true },
    type: { type: String, required: true, enum: NOTIFICATION_TYPES },
    toEmail: { type: String, required: true },
    subject: { type: String, required: true },
    body: { type: String, required: true },
    status: { type: String, required: true, enum: NOTIFICATION_STATUSES, default: 'PENDING' },
    attempts: { type: Number, required: true, default: 0 },
    maxAttempts: { type: Number, required: true, default: 5 },
    lockedUntil: { type: Date, default: null },
    lastError: { type: String, default: null, maxlength: 300 },
    deliveryMode: { type: String, enum: DELIVERY_MODES, default: null },
    sentAt: { type: Date, default: null },
    isDemo: { type: Boolean, required: true, default: false },
  },
  {
    collection: 'notifications',
    timestamps: true,
    strict: 'throw',
  },
);

notificationSchema.index({ shipmentId: 1, type: 1 }, { unique: true });
notificationSchema.index({ status: 1, createdAt: 1 });

export type NotificationDoc = InferSchemaType<typeof notificationSchema> & {
  _id: Types.ObjectId;
};

export const Notification = mongoose.model('Notification', notificationSchema);
