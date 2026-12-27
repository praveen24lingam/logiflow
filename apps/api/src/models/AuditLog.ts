import mongoose, { type InferSchemaType, Schema, type Types } from 'mongoose';
import { USER_ROLES } from './User.js';

export const AUDIT_ACTIONS = [
  'SHIPMENT_BOOKED',
  'DRIVER_ASSIGNED',
  'DRIVER_REASSIGNED',
  'STATUS_CHANGED',
  'SHIPMENT_CANCELLED',
  'DRIVER_CREATED',
  'NOTIFICATION_RETRIED',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const AUDIT_ENTITY_TYPES = ['SHIPMENT', 'USER', 'NOTIFICATION'] as const;
export type AuditEntityType = (typeof AUDIT_ENTITY_TYPES)[number];

const actorSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, required: true },
    role: { type: String, required: true, enum: USER_ROLES },
    name: { type: String, required: true },
  },
  { _id: false, strict: 'throw' },
);

const auditLogSchema = new Schema(
  {
    action: { type: String, required: true, enum: AUDIT_ACTIONS },
    actor: { type: actorSchema, required: true },
    entityType: { type: String, required: true, enum: AUDIT_ENTITY_TYPES },
    entityId: { type: Schema.Types.ObjectId, required: true },
    entityLabel: { type: String, required: true },
    before: { type: Schema.Types.Mixed, default: null },
    after: { type: Schema.Types.Mixed, default: null },
    requestId: { type: String, required: true },
    createdAt: { type: Date, required: true, default: () => new Date() },
  },
  {
    collection: 'auditLogs',
    timestamps: false,
    strict: 'throw',
  },
);

auditLogSchema.index({ createdAt: -1, _id: -1 });
auditLogSchema.index({ action: 1, createdAt: -1, _id: -1 });
auditLogSchema.index({ entityId: 1, createdAt: -1 });

export type AuditLogDoc = InferSchemaType<typeof auditLogSchema> & {
  _id: Types.ObjectId;
};

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
