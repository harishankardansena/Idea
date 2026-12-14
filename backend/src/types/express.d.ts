import { UserRole } from '@chs/shared';

export interface AuthenticatedUser {
  id: string;
  phone: string;
  name: string | null;
  role: UserRole;
  providerId?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      rawBody?: Buffer;
    }
  }
}

export {};
