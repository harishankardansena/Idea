import type { ReactNode } from 'react';
import {
  BookingStatus,
  BookingType,
  PaymentStatus,
  PricingType,
  TicketStatus,
  VerificationStatus,
} from '@chs/shared';

type BadgeVariant = 'slate' | 'emerald' | 'amber' | 'red' | 'blue' | 'indigo' | 'purple';

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  slate: 'bg-slate-100 text-slate-700 ring-slate-200',
  emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  amber: 'bg-amber-50 text-amber-800 ring-amber-200',
  red: 'bg-rose-50 text-rose-700 ring-rose-200',
  blue: 'bg-sky-50 text-sky-700 ring-sky-200',
  indigo: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  purple: 'bg-purple-50 text-purple-700 ring-purple-200',
};

export function Badge({
  children,
  variant = 'slate',
  className = '',
}: {
  children: ReactNode;
  variant?: BadgeVariant;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {children}
    </span>
  );
}

export function VerificationBadge({ status }: { status: VerificationStatus }) {
  const map: Record<VerificationStatus, BadgeVariant> = {
    [VerificationStatus.PENDING]: 'amber',
    [VerificationStatus.VERIFIED]: 'emerald',
    [VerificationStatus.REJECTED]: 'red',
  };
  return <Badge variant={map[status] || 'slate'}>{status}</Badge>;
}

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  const map: Record<BookingStatus, BadgeVariant> = {
    [BookingStatus.REQUESTED]: 'slate',
    [BookingStatus.MATCHING]: 'amber',
    [BookingStatus.SCHEDULED]: 'blue',
    [BookingStatus.QUOTATION_OPEN]: 'purple',
    [BookingStatus.QUOTES_RECEIVED]: 'purple',
    [BookingStatus.QUOTE_ACCEPTED]: 'indigo',
    [BookingStatus.ACCEPTED]: 'indigo',
    [BookingStatus.PROVIDER_EN_ROUTE]: 'blue',
    [BookingStatus.ARRIVED]: 'blue',
    [BookingStatus.IN_PROGRESS]: 'indigo',
    [BookingStatus.REVISION_PENDING]: 'amber',
    [BookingStatus.COMPLETED]: 'emerald',
    [BookingStatus.PAYMENT_CONFIRMED]: 'emerald',
    [BookingStatus.CLOSED]: 'slate',
    [BookingStatus.CANCELLED]: 'red',
    [BookingStatus.EXPIRED]: 'slate',
    [BookingStatus.NO_PROVIDER_FOUND]: 'red',
    [BookingStatus.REJECTED]: 'red',
    [BookingStatus.DISPUTED]: 'red',
  };

  return <Badge variant={map[status] || 'slate'}>{status.replace(/_/g, ' ')}</Badge>;
}

export function BookingTypeBadge({ type }: { type: BookingType }) {
  return (
    <Badge variant={type === BookingType.INSTANT ? 'indigo' : 'blue'}>
      {type}
    </Badge>
  );
}

export function PricingTypeBadge({ type }: { type: PricingType }) {
  return (
    <Badge variant={type === PricingType.FIXED ? 'slate' : 'purple'}>
      {type}
    </Badge>
  );
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const map: Record<PaymentStatus, BadgeVariant> = {
    [PaymentStatus.PENDING]: 'amber',
    [PaymentStatus.PAID]: 'emerald',
    [PaymentStatus.FAILED]: 'red',
    [PaymentStatus.REFUND_PENDING]: 'amber',
    [PaymentStatus.REFUNDED]: 'purple',
    [PaymentStatus.DISPUTED]: 'red',
  };
  return <Badge variant={map[status] || 'slate'}>{status.replace(/_/g, ' ')}</Badge>;
}

export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  const map: Record<TicketStatus, BadgeVariant> = {
    [TicketStatus.OPEN]: 'red',
    [TicketStatus.IN_REVIEW]: 'amber',
    [TicketStatus.RESOLVED]: 'emerald',
    [TicketStatus.CLOSED]: 'slate',
  };
  return <Badge variant={map[status] || 'slate'}>{status.replace(/_/g, ' ')}</Badge>;
}
