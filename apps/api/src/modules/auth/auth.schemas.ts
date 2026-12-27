import { z } from 'zod';

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^[5-9][0-9]{9}$/, 'Enter a 10-digit phone number starting with 5 to 9.');

export const passwordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters.')
  .max(72, 'Password must be 72 characters or fewer.')
  .refine(
    (value) => Buffer.byteLength(value, 'utf8') <= 72,
    'Password must be 72 bytes or fewer.',
  );

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Enter a name with at least 2 characters.')
      .max(80, 'Name must be 80 characters or fewer.'),
    email: z.email('Enter a valid email address.').trim().toLowerCase(),
    phone: phoneSchema,
    password: passwordSchema,
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.email('Enter a valid email address.').trim().toLowerCase(),
    password: z.string().min(1, 'Enter your password.'),
  })
  .strict();

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
