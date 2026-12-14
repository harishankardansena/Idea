import {
  AuthUserDto,
  BookingDto,
  BookingStatus,
  CategoryDto,
  PaymentMethod,
  PaymentStatus,
  ServiceDto,
  ServiceZoneDto,
  TicketStatus,
  UserRole,
  VerificationStatus,
} from '@chs/shared';

export type LedgerEntryType =
  | 'CASH_COMMISSION_DEBIT'
  | 'ONLINE_EARNING_CREDIT'
  | 'PAYOUT_DEBIT'
  | 'ADJUSTMENT';

export interface DashboardMetrics {
  totalBookings: number;
  activeMatchingCount: number;
  escalatedCount: number;
  noProviderFoundCount?: number;
  disputedCount?: number;
  verifiedProviders: number;
  pendingProviders: number;
  totalProviders?: number;
  grossCommissionPaise: number;
  totalRevenuePaise?: number;
  openTicketsCount?: number;
  activeZonesCount?: number;
  recentBookings?: AdminBooking[];
}

export interface ProviderDocumentItem {
  id: string;
  providerId: string;
  docType: string;
  r2ObjectKey: string;
  status: VerificationStatus;
  notes: string | null;
  signedUrl?: string | null;
  url?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface AdminProvider {
  id: string;
  userId: string;
  activeCityId: string;
  skills: string[];
  experienceYears: number;
  verificationStatus: VerificationStatus;
  rejectionReason: string | null;
  maxRadiusKm: number;
  latitude: number | null;
  longitude: number | null;
  locationUpdatedAt: string | null;
  isOnline: boolean;
  currentBookingId: string | null;
  rating: number;
  totalRatings: number;
  completedJobs: number;
  ledgerBalancePaise: number;
  payoutAccountReference: string | null;
  createdAt: string;
  updatedAt?: string;
  user: Pick<AuthUserDto, 'id' | 'name' | 'phone' | 'email' | 'profileImageKey'> & {
    status?: string;
  };
  activeCity?: ServiceZoneDto;
  documents?: ProviderDocumentItem[];
  categories?: Array<{
    categoryId: string;
    category?: CategoryDto;
  }>;
}

export interface AdminZone extends ServiceZoneDto {
  createdAt?: string;
  updatedAt?: string;
  _count?: {
    providers?: number;
    bookings?: number;
  };
}

export interface AdminCategory extends CategoryDto {
  sortOrder?: number;
  createdAt?: string;
  _count?: {
    services?: number;
    bookings?: number;
  };
}

export interface AdminService extends ServiceDto {
  category?: CategoryDto;
  createdAt?: string;
}

export interface BookingEventItem {
  id: string;
  bookingId: string;
  fromStatus: BookingStatus | null;
  toStatus: BookingStatus;
  actorId: string | null;
  actorRole: UserRole | null;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

export interface AdminBooking extends BookingDto {
  estimatedMinutes?: number;
  extraWorkAmountPaise?: number | null;
  extraWorkDescription?: string | null;
  cancellationFeePaise?: number;
  cancelledBy?: UserRole | null;
  cancellationReason?: string | null;
  completedAt?: string | null;
  updatedAt?: string;
  customer?: {
    id: string;
    name: string | null;
    phone: string;
  };
  provider?: {
    id: string;
    userId: string;
    rating?: number;
    user?: {
      id: string;
      name: string | null;
      phone: string;
    };
  } | null;
  city?: ServiceZoneDto;
  category?: CategoryDto;
  service?: ServiceDto;
  events?: BookingEventItem[];
}

export interface CommissionLedgerItem {
  id: string;
  providerId: string;
  bookingId: string | null;
  entryType: LedgerEntryType;
  amountPaise: number;
  description: string;
  createdAt: string;
  provider?: {
    id: string;
    user?: {
      name: string | null;
      phone: string;
    };
  };
  booking?: {
    id: string;
    service?: {
      name: string;
    };
  } | null;
}

export interface PaymentTransactionItem {
  id: string;
  bookingId: string;
  method: PaymentMethod;
  amountPaise: number;
  status: PaymentStatus;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  paidAt: string | null;
  createdAt: string;
  booking?: {
    id: string;
    platformCommissionPaise: number | null;
    customer?: { name: string | null; phone: string };
    provider?: { user?: { name: string | null; phone: string } } | null;
    service?: { name: string };
  };
}

export interface PayoutItem {
  id: string;
  providerId: string;
  amountPaise: number;
  status: string;
  reference: string | null;
  processedAt: string | null;
  createdAt: string;
  provider?: {
    id: string;
    payoutAccountReference: string | null;
    user?: {
      name: string | null;
      phone: string;
    };
  };
}

export interface TransactionsPayload {
  ledgers: CommissionLedgerItem[];
  payments: PaymentTransactionItem[];
  payouts: PayoutItem[];
}

export interface AdminSupportTicket {
  id: string;
  bookingId: string | null;
  reporterId: string;
  subject: string;
  message: string;
  status: TicketStatus;
  resolution: string | null;
  createdAt: string;
  updatedAt: string;
  reporter?: {
    id: string;
    name: string | null;
    phone: string;
    role: UserRole;
  };
  booking?: {
    id: string;
    bookingStatus: BookingStatus;
    customerAddress?: string;
    service?: { name: string };
  } | null;
}

export interface AdminAuditLog {
  id: string;
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  payload: Record<string, unknown> | null;
  createdAt: string;
  actor?: {
    id: string;
    name: string | null;
    phone: string;
    role: UserRole;
  };
}
