import { z } from 'zod';
import { USER_ROLES } from '../constants/enums.js';

export const registerSchema = z
  .object({
    organizationName: z.string().min(2).max(160).optional(),
    organizationSlug: z
      .string()
      .min(2)
      .max(100)
      .regex(/^[a-z0-9-]+$/)
      .optional(),
    name: z.string().min(2).max(160),
    email: z.string().email().max(254),
    password: z.string().min(8).max(128),
    role: z.enum(USER_ROLES).optional()
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().email().max(254),
    password: z.string().min(1).max(128),
    organizationSlug: z
      .string()
      .min(2)
      .max(100)
      .regex(/^[a-z0-9-]+$/)
      .optional()
  })
  .strict();

export const refreshSchema = z
  .object({
    refreshToken: z.string().min(16).optional()
  })
  .strict()
  .default({});

export const logoutSchema = z
  .object({
    refreshToken: z.string().min(16).optional()
  })
  .strict()
  .default({});
