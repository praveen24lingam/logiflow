import mongoose, { type InferSchemaType, Schema, type Types } from 'mongoose';

export const SHIPMENT_STATUSES = [
  'BOOKED',
  'ASSIGNED',
  'PICKED_UP',
  'IN_TRANSIT',
  'DELIVERED',
  'CANCELLED',
] as const;
export type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];

export const ACTIVE_SHIPMENT_STATUSES = ['ASSIGNED', 'PICKED_UP', 'IN_TRANSIT'] as const;

const addressSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    phone: { type: String, required: true, match: /^[5-9][0-9]{9}$/ },
    addressLine: { type: String, required: true, trim: true, minlength: 5, maxlength: 200 },
    city: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    state: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    pincode: { type: String, required: true, match: /^[1-9][0-9]{5}$/ },
  },
  { _id: false, strict: 'throw' },
);

const parcelSchema = new Schema(
  {
    description: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    weightGrams: {
      type: Number,
      required: true,
      min: 1,
      max: 50000,
      validate: Number.isInteger,
    },
  },
  { _id: false, strict: 'throw' },
);

const shipmentSchema = new Schema(
  {
    trackingNumber: { type: String, required: true, match: /^LF[0-9]{10}$/ },
    customerId: { type: Schema.Types.ObjectId, required: true, ref: 'User' },
    sender: { type: addressSchema, required: true },
    receiver: { type: addressSchema, required: true },
    receiverNameLower: { type: String, required: true },
    parcel: { type: parcelSchema, required: true },
    status: { type: String, required: true, enum: SHIPMENT_STATUSES },
    driverId: { type: Schema.Types.ObjectId, default: null, ref: 'User' },
    expectedDeliveryAt: { type: Date, required: true },
    deliveredAt: { type: Date, default: null },
    isDemo: { type: Boolean, required: true, default: false },
  },
  {
    collection: 'shipments',
    timestamps: true,
    strict: 'throw',
  },
);

shipmentSchema.index({ trackingNumber: 1 }, { unique: true });
shipmentSchema.index(
  { driverId: 1 },
  {
    name: 'one_active_shipment_per_driver',
    unique: true,
    partialFilterExpression: { status: { $in: ['ASSIGNED', 'PICKED_UP', 'IN_TRANSIT'] } },
  },
);
shipmentSchema.index({ customerId: 1, createdAt: -1, _id: -1 });
shipmentSchema.index({ driverId: 1, createdAt: -1, _id: -1 });
shipmentSchema.index({ status: 1, createdAt: -1, _id: -1 });
shipmentSchema.index({ createdAt: -1, _id: -1 });
shipmentSchema.index({ receiverNameLower: 1 });
shipmentSchema.index({ status: 1, expectedDeliveryAt: 1 });
shipmentSchema.index(
  { deliveredAt: 1 },
  { partialFilterExpression: { deliveredAt: { $type: 'date' } } },
);

export const shipmentValidator = {
  $jsonSchema: {
    bsonType: 'object',
    required: [
      'trackingNumber',
      'customerId',
      'sender',
      'receiver',
      'receiverNameLower',
      'parcel',
      'status',
      'driverId',
      'expectedDeliveryAt',
      'deliveredAt',
      'isDemo',
    ],
    properties: {
      trackingNumber: { bsonType: 'string', pattern: '^LF[0-9]{10}$' },
      customerId: { bsonType: 'objectId' },
    },
    oneOf: [
      {
        properties: {
          status: { enum: ['BOOKED'] },
          driverId: { bsonType: 'null' },
          deliveredAt: { bsonType: 'null' },
        },
      },
      {
        properties: {
          status: { enum: ['ASSIGNED', 'PICKED_UP', 'IN_TRANSIT'] },
          driverId: { bsonType: 'objectId' },
          deliveredAt: { bsonType: 'null' },
        },
      },
      {
        properties: {
          status: { enum: ['DELIVERED'] },
          driverId: { bsonType: 'objectId' },
          deliveredAt: { bsonType: 'date' },
        },
      },
      {
        properties: {
          status: { enum: ['CANCELLED'] },
          driverId: { bsonType: ['objectId', 'null'] },
          deliveredAt: { bsonType: 'null' },
        },
      },
    ],
  },
};

export type ShipmentDoc = InferSchemaType<typeof shipmentSchema> & {
  _id: Types.ObjectId;
};

export const Shipment = mongoose.model('Shipment', shipmentSchema);
