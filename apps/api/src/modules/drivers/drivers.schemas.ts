import { z } from 'zod';
import { passwordSchema, phoneSchema } from '../auth/auth.schemas.js';
import { VEHICLE_TYPES } from '../../models/User.js';

export const listDriversQuerySchema = z
  .object({
    available: z.enum(['true', 'false']).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict();

export const createDriverSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Enter a name with at least 2 characters.')
      .max(80, 'Name must be 80 characters or fewer.'),
    email: z.email('Enter a valid email address.').trim().toLowerCase(),
    phone: phoneSchema,
    password: passwordSchema,
    vehicleType: z.enum(VEHICLE_TYPES),
    vehicleNumber: z
      .string()
      .trim()
      .toUpperCase()
      .regex(
        /^[A-Z0-9 ]{6,15}$/,
        'Enter 6 to 15 letters, digits, or spaces.',
      ),
  })
  .strict();

export type ListDriversQuery = z.infer<typeof listDriversQuerySchema>;
export type CreateDriverInput = z.infer<typeof createDriverSchema>;
