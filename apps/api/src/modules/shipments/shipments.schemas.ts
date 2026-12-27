import { z } from 'zod';
import { SHIPMENT_STATUSES } from '../../models/Shipment.js';
import { phoneSchema } from '../auth/auth.schemas.js';

export const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid ID format.');

export const idempotencyKeySchema = z.uuid();

export const addressSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Enter a name with at least 2 characters.')
      .max(80, 'Name must be 80 characters or fewer.'),
    phone: phoneSchema,
    addressLine: z
      .string()
      .trim()
      .min(5, 'Enter an address with at least 5 characters.')
      .max(200, 'Address must be 200 characters or fewer.'),
    city: z
      .string()
      .trim()
      .min(2, 'Enter a city name.')
      .max(60, 'City name must be 60 characters or fewer.'),
    state: z
      .string()
      .trim()
      .min(2, 'Choose a state.')
      .max(60, 'State name must be 60 characters or fewer.'),
    pincode: z
      .string()
      .trim()
      .regex(/^[1-9][0-9]{5}$/, 'Enter a 6-digit PIN code.'),
  })
  .strict();

export const parcelSchema = z
  .object({
    description: z
      .string()
      .trim()
      .min(2, 'Describe what is inside the parcel.')
      .max(120, 'Description must be 120 characters or fewer.'),
    weightGrams: z
      .number()
      .int('Weight must be a whole number of grams.')
      .min(1, 'Weight must be at least 1 gram.')
      .max(50000, 'Weight must be 50 kg (50,000 g) or less.'),
  })
  .strict();

export const createShipmentSchema = z
  .object({
    sender: addressSchema,
    receiver: addressSchema,
    parcel: parcelSchema,
  })
  .strict();

export const shipmentIdParamsSchema = z
  .object({
    shipmentId: objectIdSchema,
  })
  .strict();

const isoDaySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format.');

export const listShipmentsQuerySchema = z
  .object({
    q: z.string().trim().max(80, 'Search text must be 80 characters or fewer.').optional(),
    status: z.enum(SHIPMENT_STATUSES).optional(),
    driverId: objectIdSchema.optional(),
    from: isoDaySchema.optional(),
    to: isoDaySchema.optional(),
    delayed: z.enum(['true', 'false']).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict()
  .refine(
    (data) => !(data.from && data.to && data.from > data.to),
    {
      message: 'Start date must not be after end date.',
      path: ['from'],
    },
  );

export const assignDriverSchema = z
  .object({
    driverId: objectIdSchema,
    expectedDriverId: objectIdSchema.nullable(),
  })
  .strict()
  .refine((data) => data.driverId !== data.expectedDriverId, {
    message: 'Choose a different driver from the currently assigned driver.',
    path: ['driverId'],
  });

export const updateStatusSchema = z
  .object({
    status: z.enum(['PICKED_UP', 'IN_TRANSIT', 'DELIVERED']),
  })
  .strict();

export type CreateShipmentInput = z.infer<typeof createShipmentSchema>;
export type ShipmentIdParams = z.infer<typeof shipmentIdParamsSchema>;
export type ListShipmentsQuery = z.infer<typeof listShipmentsQuerySchema>;
export type AssignDriverInput = z.infer<typeof assignDriverSchema>;
export type UpdateStatusInput = z.infer<typeof updateStatusSchema>;
