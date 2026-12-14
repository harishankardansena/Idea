import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { UserRole, UserStatus } from '@chs/shared';
import { prisma } from '../config/database';
import { env } from '../config/env';
import { AppError } from './errorHandler';

export interface AccessTokenPayload {
  sub: string;
  role: UserRole;
  phone: string;
  type: 'access';
}

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError(401, 'UNAUTHORIZED', 'Missing or invalid authorization header');
    }

    const token = authHeader.slice(7).trim();
    let payload: AccessTokenPayload;
    try {
      payload = jwt.verify(token, env.JWT_SECRET) as AccessTokenPayload;
    } catch {
      throw new AppError(401, 'INVALID_TOKEN', 'Access token is invalid or expired');
    }

    if (payload.type !== 'access' || !payload.sub) {
      throw new AppError(401, 'INVALID_TOKEN', 'Invalid token payload');
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        phone: true,
        name: true,
        role: true,
        status: true,
        providerProfile: {
          select: { id: true },
        },
      },
    });

    if (!user) {
      throw new AppError(401, 'UNAUTHORIZED', 'User account not found');
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new AppError(403, 'ACCOUNT_SUSPENDED', 'Your account has been suspended');
    }

    req.user = {
      id: user.id,
      phone: user.phone,
      name: user.name,
      role: user.role as UserRole,
      providerId: user.providerProfile?.id,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }
  await authenticate(req, res, next);
}
