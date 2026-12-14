import { NextFunction, Request, Response } from 'express';
import { UserRole } from '@chs/shared';
import { AppError } from './errorHandler';

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(
          403,
          'FORBIDDEN',
          `Access restricted to roles: ${allowedRoles.join(', ')}`,
        ),
      );
      return;
    }

    next();
  };
}
