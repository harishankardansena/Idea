import crypto from 'node:crypto';
import jwt, { SignOptions } from 'jsonwebtoken';
import { AuthTokensDto, AuthUserDto, UserRole, UserStatus } from '@chs/shared';
import { prisma } from '../../config/database';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { getRedisClient } from '../../config/redis';
import { AppError } from '../../middleware/errorHandler';

const OTP_TTL_SECONDS = 300;
const inMemoryOtpStore = new Map<string, { otpHash: string; expiresAt: number }>();

function hashValue(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function getOtpKey(phone: string): string {
  return `otp:${phone}`;
}

async function storeOtp(phone: string, otp: string): Promise<void> {
  const otpHash = hashValue(otp);
  const redis = getRedisClient();

  if (redis) {
    await redis.set(getOtpKey(phone), otpHash, 'EX', OTP_TTL_SECONDS);
    return;
  }

  inMemoryOtpStore.set(phone, {
    otpHash,
    expiresAt: Date.now() + OTP_TTL_SECONDS * 1000,
  });
}

async function validateStoredOtp(phone: string, otp: string): Promise<boolean> {
  if (env.OTP_MODE === 'mock' && otp === env.MOCK_OTP) {
    return true;
  }

  const otpHash = hashValue(otp);
  const redis = getRedisClient();

  if (redis) {
    const saved = await redis.get(getOtpKey(phone));
    if (!saved || saved !== otpHash) {
      return false;
    }
    await redis.del(getOtpKey(phone));
    return true;
  }

  const entry = inMemoryOtpStore.get(phone);
  if (!entry || entry.expiresAt < Date.now() || entry.otpHash !== otpHash) {
    return false;
  }
  inMemoryOtpStore.delete(phone);
  return true;
}

function signAccessToken(user: { id: string; role: UserRole; phone: string }): string {
  const options: SignOptions = { expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'] };
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      phone: user.phone,
      type: 'access',
    },
    env.JWT_SECRET,
    options,
  );
}

function signRefreshToken(user: { id: string }): { token: string; expiresAt: Date } {
  const options: SignOptions = {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as SignOptions['expiresIn'],
  };
  const token = jwt.sign(
    {
      sub: user.id,
      jti: crypto.randomUUID(),
      type: 'refresh',
    },
    env.JWT_REFRESH_SECRET,
    options,
  );

  const decoded = jwt.decode(token) as { exp?: number } | null;
  const expiresAt = decoded?.exp
    ? new Date(decoded.exp * 1000)
    : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  return { token, expiresAt };
}

function mapUserDto(user: {
  id: string;
  name: string | null;
  phone: string;
  email: string | null;
  role: string;
  profileImageKey: string | null;
}): AuthUserDto {
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    email: user.email,
    role: user.role as UserRole,
    profileImageKey: user.profileImageKey,
  };
}

export async function sendOtp(phone: string): Promise<{
  sent: boolean;
  phone: string;
  expiresInSeconds: number;
  mode: string;
}> {
  const otp =
    env.OTP_MODE === 'mock' ? env.MOCK_OTP : crypto.randomInt(100000, 1000000).toString();

  await storeOtp(phone, otp);

  if (env.OTP_MODE === 'msg91') {
    if (!env.MSG91_AUTH_KEY || !env.MSG91_TEMPLATE_ID) {
      throw new AppError(
        500,
        'OTP_CONFIG_ERROR',
        'MSG91 credentials are not configured on the server',
      );
    }

    const response = await fetch('https://control.msg91.com/api/v5/otp', {
      method: 'POST',
      headers: {
        authkey: env.MSG91_AUTH_KEY,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        template_id: env.MSG91_TEMPLATE_ID,
        mobile: phone.replace(/^\+/, ''),
        otp,
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      logger.error({ status: response.status, text }, 'MSG91 OTP send failed');
      throw new AppError(502, 'OTP_DELIVERY_FAILED', 'Failed to send OTP via SMS gateway');
    }
  } else {
    logger.info({ phone, mode: env.OTP_MODE }, 'Mock OTP issued');
  }

  return {
    sent: true,
    phone,
    expiresInSeconds: OTP_TTL_SECONDS,
    mode: env.OTP_MODE,
  };
}

export async function verifyOtp(params: {
  phone: string;
  otp: string;
  name?: string;
  role?: UserRole.CUSTOMER | UserRole.PROVIDER;
}): Promise<AuthTokensDto> {
  const isValid = await validateStoredOtp(params.phone, params.otp);
  if (!isValid) {
    throw new AppError(401, 'INVALID_OTP', 'Invalid or expired OTP');
  }

  let user = await prisma.user.findUnique({
    where: { phone: params.phone },
  });

  if (!user) {
    user = await prisma.user.create({
      data: {
        phone: params.phone,
        name: params.name ?? null,
        role: params.role ?? UserRole.CUSTOMER,
        status: UserStatus.ACTIVE,
      },
    });
  } else {
    if (user.status !== UserStatus.ACTIVE) {
      throw new AppError(403, 'ACCOUNT_SUSPENDED', 'Your account has been suspended');
    }

    if (params.name && !user.name) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { name: params.name },
      });
    }
  }

  const accessToken = signAccessToken({
    id: user.id,
    role: user.role as UserRole,
    phone: user.phone,
  });
  const refresh = signRefreshToken({ id: user.id });

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashValue(refresh.token),
      expiresAt: refresh.expiresAt,
    },
  });

  return {
    accessToken,
    refreshToken: refresh.token,
    user: mapUserDto(user),
  };
}

export async function refreshAuthTokens(refreshToken: string): Promise<AuthTokensDto> {
  let decoded: { sub: string; type: string };
  try {
    decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET) as { sub: string; type: string };
  } catch {
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired');
  }

  if (decoded.type !== 'refresh' || !decoded.sub) {
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Invalid refresh token payload');
  }

  const tokenHash = hashValue(refreshToken);
  const existingToken = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!existingToken || existingToken.revokedAt || existingToken.expiresAt < new Date()) {
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token has been revoked or expired');
  }

  if (existingToken.user.status !== UserStatus.ACTIVE) {
    throw new AppError(403, 'ACCOUNT_SUSPENDED', 'Your account has been suspended');
  }

  const newAccessToken = signAccessToken({
    id: existingToken.user.id,
    role: existingToken.user.role as UserRole,
    phone: existingToken.user.phone,
  });
  const nextRefresh = signRefreshToken({ id: existingToken.user.id });

  await prisma.$transaction([
    prisma.refreshToken.update({
      where: { id: existingToken.id },
      data: { revokedAt: new Date() },
    }),
    prisma.refreshToken.create({
      data: {
        userId: existingToken.user.id,
        tokenHash: hashValue(nextRefresh.token),
        expiresAt: nextRefresh.expiresAt,
      },
    }),
  ]);

  return {
    accessToken: newAccessToken,
    refreshToken: nextRefresh.token,
    user: mapUserDto(existingToken.user),
  };
}

export async function logoutUser(params: {
  userId?: string;
  refreshToken?: string;
  allDevices?: boolean;
}): Promise<{ loggedOut: boolean }> {
  if (params.allDevices && params.userId) {
    await prisma.refreshToken.updateMany({
      where: { userId: params.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { loggedOut: true };
  }

  if (params.refreshToken) {
    const tokenHash = hashValue(params.refreshToken);
    await prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  return { loggedOut: true };
}

export async function getCurrentUser(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      phone: true,
      email: true,
      role: true,
      status: true,
      profileImageKey: true,
      createdAt: true,
      providerProfile: {
        select: {
          id: true,
          activeCityId: true,
          verificationStatus: true,
          isOnline: true,
          rating: true,
          completedJobs: true,
          ledgerBalancePaise: true,
        },
      },
    },
  });

  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }

  return user;
}
