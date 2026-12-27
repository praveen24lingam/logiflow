import mongoose, { type InferSchemaType, Schema, type Types } from 'mongoose';

export const USER_ROLES = ['CUSTOMER', 'ADMIN', 'DRIVER'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const VEHICLE_TYPES = ['BIKE', 'VAN'] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, required: true, match: /^[5-9][0-9]{9}$/ },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, required: true, enum: USER_ROLES },
    vehicleType: { type: String, enum: VEHICLE_TYPES, required: false },
    vehicleNumber: { type: String, trim: true, uppercase: true, required: false },
    // Intentionally no default: customers and admins must not have this field (enforced by $jsonSchema).
    activeShipmentId: { type: Schema.Types.ObjectId, required: false },
    isDemo: { type: Boolean, required: true, default: false },
  },
  {
    collection: 'users',
    timestamps: true,
    strict: 'throw',
  },
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index(
  { activeShipmentId: 1 },
  {
    unique: true,
    partialFilterExpression: { activeShipmentId: { $type: 'objectId' } },
  },
);
userSchema.index({ role: 1, activeShipmentId: 1, name: 1 });

export const userValidator = {
  $jsonSchema: {
    bsonType: 'object',
    required: ['name', 'email', 'phone', 'passwordHash', 'role', 'isDemo'],
    properties: {
      role: { enum: ['CUSTOMER', 'ADMIN', 'DRIVER'] },
      isDemo: { bsonType: 'bool' },
    },
    oneOf: [
      {
        properties: {
          role: { enum: ['DRIVER'] },
          vehicleType: { enum: ['BIKE', 'VAN'] },
          activeShipmentId: { bsonType: ['objectId', 'null'] },
        },
        required: ['vehicleType', 'vehicleNumber', 'activeShipmentId'],
      },
      {
        properties: { role: { enum: ['CUSTOMER', 'ADMIN'] } },
        not: { required: ['activeShipmentId'] },
      },
    ],
  },
};

export type UserDoc = InferSchemaType<typeof userSchema> & {
  _id: Types.ObjectId;
};

export const User = mongoose.model('User', userSchema);
