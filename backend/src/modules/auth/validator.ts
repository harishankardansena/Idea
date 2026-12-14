import { z } from 'zod';
import { UserRole } from '@chs/shared';

export const phoneSchema = z
  .string()
  .trim()
  .transform((val) => {
    const cleaned = val.replace(/[\s-]/g, '');
    if (/^[6-9]\d{9}$/.test(cleaned)) {
      return `+91${cleaned}`;
    }
    return cleaned;
  })
  .refine((val) => /^\+?[1-9]\d{9,14}$/.test(val), {
    message: 'Enter a valid 10-digit Indian mobile number or E.164 phone number',
  });

export const sendOtpBodySchema = z.object({
  phone: phoneSchema,
  role: z.enum([UserRole.CUSTOMER, UserRole.PROVIDER]).optional(),
});

export const verifyOtpBodySchema = z.object({
  phone: phoneSchema,
  otp: z.string().trim().length(6, 'OTP must be 6 digits'),
  name: z.string().trim().min(2).max(80).optional(),
  role: z.enum([UserRole.CUSTOMER, UserRole.PROVIDER]).optional(),
});

export const refreshTokenBodySchema = z.object({
  refreshToken: z.string().min(10, 'Refresh token is required'),
});

export const logoutBodySchema = z.object({
  refreshToken: z.string().min(10).optional(),
  allDevices: z.boolean().optional(),
});
