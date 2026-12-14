import {
  BookingStatus,
  BookingType,
  PaymentMethod,
  PaymentStatus,
  PricingType,
  UserRole,
  VerificationStatus,
} from './enums';

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface AuthUserDto {
  id: string;
  name: string | null;
  phone: string;
  email: string | null;
  role: UserRole;
  profileImageKey: string | null;
}

export interface AuthTokensDto {
  accessToken: string;
  refreshToken: string;
  user: AuthUserDto;
}

export interface ServiceZoneDto {
  id: string;
  name: string;
  city: string;
  state: string;
  isActive: boolean;
  centerLat: number;
  centerLng: number;
  defaultRadiusKm: number;
}

export interface CategoryDto {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
  commissionPercent: number;
  isActive: boolean;
}

export interface ServiceDto {
  id: string;
  categoryId: string;
  name: string;
  description: string | null;
  pricingType: PricingType;
  basePricePaise: number;
  inspectionFeePaise: number;
  estimatedMinutes: number;
  isActive: boolean;
}

export interface ProviderSummaryDto {
  id: string;
  userId: string;
  name: string;
  verificationStatus: VerificationStatus;
  isOnline: boolean;
  rating: number;
  completedJobs: number;
  ledgerBalancePaise: number;
  distanceKm?: number;
}

export interface BookingDto {
  id: string;
  customerId: string;
  providerId: string | null;
  cityId: string;
  categoryId: string;
  serviceId: string;
  bookingType: BookingType;
  pricingType: PricingType;
  scheduledAt: string | null;
  customerAddress: string;
  latitude: number;
  longitude: number;
  description: string | null;
  startOtp?: string;
  quotedAmountPaise: number | null;
  finalAmountPaise: number | null;
  platformCommissionPaise: number | null;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  bookingStatus: BookingStatus;
  createdAt: string;
}
