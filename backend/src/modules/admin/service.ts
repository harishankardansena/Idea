import { Prisma } from '@prisma/client';
import {
  BookingStatus,
  BookingType,
  OfferStatus,
  PLATFORM_CONSTANTS,
  PaymentStatus,
  SOCKET_EVENTS,
  TicketStatus,
  UserRole,
  UserStatus,
  VerificationStatus,
} from '@chs/shared';
import { prisma } from '../../config/database';
import { AppError } from '../../middleware/errorHandler';
import {
  ACTIVE_PROVIDER_JOB_STATUSES,
  assertValidBookingTransition,
} from '../../utils/bookingUtils';
import { emitToRoom } from '../../utils/socketEmitter';

export async function getDashboardStats() {
  const [
    totalUsers,
    totalProviders,
    pendingVerifications,
    totalBookings,
    activeBookings,
    completedBookings,
    openTickets,
    revenueAgg,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.provider.count(),
    prisma.provider.count({ where: { verificationStatus: VerificationStatus.PENDING } }),
    prisma.booking.count(),
    prisma.booking.count({ where: { bookingStatus: { in: ACTIVE_PROVIDER_JOB_STATUSES } } }),
    prisma.booking.count({
      where: {
        bookingStatus: {
          in: [BookingStatus.COMPLETED, BookingStatus.PAYMENT_CONFIRMED, BookingStatus.CLOSED],
        },
      },
    }),
    prisma.supportTicket.count({
      where: { status: { in: [TicketStatus.OPEN, TicketStatus.IN_REVIEW] } },
    }),
    prisma.booking.aggregate({
      where: {
        bookingStatus: {
          in: [BookingStatus.COMPLETED, BookingStatus.PAYMENT_CONFIRMED, BookingStatus.CLOSED],
        },
      },
      _sum: {
        finalAmountPaise: true,
        platformCommissionPaise: true,
      },
    }),
  ]);

  return {
    totalUsers,
    totalProviders,
    pendingVerifications,
    totalBookings,
    activeBookings,
    completedBookings,
    openTickets,
    totalRevenuePaise: revenueAgg._sum.finalAmountPaise ?? 0,
    totalCommissionPaise: revenueAgg._sum.platformCommissionPaise ?? 0,
  };
}

export async function listUsers(query: {
  page: number;
  limit: number;
  role?: UserRole;
  status?: UserStatus;
  search?: string;
}) {
  const where: Prisma.UserWhereInput = {
    ...(query.role ? { role: query.role } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.search
      ? {
          OR: [
            { name: { contains: query.search, mode: 'insensitive' } },
            { phone: { contains: query.search, mode: 'insensitive' } },
            { email: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const skip = (query.page - 1) * query.limit;
  const [items, total] = await Promise.all([
    prisma.user.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        role: true,
        status: true,
        createdAt: true,
      },
    }),
    prisma.user.count({ where }),
  ]);

  return { items, total, page: query.page, limit: query.limit };
}

export async function updateUserStatus(
  userId: string,
  status: UserStatus,
  actorId: string,
) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id: userId },
      data: { status },
    });

    await tx.auditLog.create({
      data: {
        actorId,
        action: 'USER_STATUS_UPDATED',
        entityType: 'User',
        entityId: userId,
        payload: { previousStatus: user.status, newStatus: status },
      },
    });

    return updated;
  });
}

export async function listProviders(query: {
  page: number;
  limit: number;
  verificationStatus?: VerificationStatus;
  cityId?: string;
  isOnline?: boolean;
}) {
  const where: Prisma.ProviderWhereInput = {
    ...(query.verificationStatus ? { verificationStatus: query.verificationStatus } : {}),
    ...(query.cityId ? { activeCityId: query.cityId } : {}),
    ...(query.isOnline !== undefined ? { isOnline: query.isOnline } : {}),
  };

  const skip = (query.page - 1) * query.limit;
  const [items, total] = await Promise.all([
    prisma.provider.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, name: true, phone: true, email: true, status: true } },
        activeCity: { select: { id: true, name: true, city: true } },
        categories: { include: { category: { select: { id: true, name: true, slug: true } } } },
        documents: true,
      },
    }),
    prisma.provider.count({ where }),
  ]);

  return { items, total, page: query.page, limit: query.limit };
}

export async function verifyProvider(
  providerId: string,
  actorId: string,
  data: { status: VerificationStatus.VERIFIED | VerificationStatus.REJECTED; rejectionReason?: string },
) {
  const provider = await prisma.provider.findUnique({ where: { id: providerId } });
  if (!provider) {
    throw new AppError(404, 'PROVIDER_NOT_FOUND', 'Provider not found');
  }

  if (data.status === VerificationStatus.REJECTED && !data.rejectionReason) {
    throw new AppError(
      400,
      'REJECTION_REASON_REQUIRED',
      'Provide a rejectionReason when rejecting a provider',
    );
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.provider.update({
      where: { id: providerId },
      data: {
        verificationStatus: data.status,
        rejectionReason: data.status === VerificationStatus.REJECTED ? data.rejectionReason! : null,
        ...(data.status === VerificationStatus.REJECTED ? { isOnline: false } : {}),
      },
      include: {
        user: { select: { id: true, name: true, phone: true } },
        activeCity: true,
      },
    });

    await tx.providerDocument.updateMany({
      where: { providerId, status: VerificationStatus.PENDING },
      data: { status: data.status },
    });

    await tx.auditLog.create({
      data: {
        actorId,
        action: 'PROVIDER_VERIFY',
        entityType: 'Provider',
        entityId: providerId,
        payload: {
          previousStatus: provider.verificationStatus,
          newStatus: data.status,
          rejectionReason: data.rejectionReason ?? null,
        },
      },
    });

    return updated;
  });
}

export async function listBookings(query: {
  page: number;
  limit: number;
  status?: BookingStatus;
  cityId?: string;
}) {
  const where: Prisma.BookingWhereInput = {
    ...(query.status ? { bookingStatus: query.status } : {}),
    ...(query.cityId ? { cityId: query.cityId } : {}),
  };

  const skip = (query.page - 1) * query.limit;
  const [items, total] = await Promise.all([
    prisma.booking.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: { createdAt: 'desc' },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        provider: {
          select: {
            id: true,
            user: { select: { id: true, name: true, phone: true } },
          },
        },
        service: { select: { id: true, name: true, pricingType: true } },
        category: { select: { id: true, name: true } },
        city: { select: { id: true, name: true, city: true } },
      },
    }),
    prisma.booking.count({ where }),
  ]);

  return { items, total, page: query.page, limit: query.limit };
}

export async function adminUpdateBooking(
  bookingId: string,
  actorId: string,
  data: { bookingStatus?: BookingStatus; cancellationReason?: string; notes?: string },
) {
  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!booking) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  }

  const currentStatus = booking.bookingStatus as BookingStatus;
  if (data.bookingStatus && data.bookingStatus !== currentStatus) {
    assertValidBookingTransition(currentStatus, data.bookingStatus);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.booking.update({
      where: { id: bookingId },
      data: {
        ...(data.bookingStatus ? { bookingStatus: data.bookingStatus } : {}),
        ...(data.bookingStatus === BookingStatus.CANCELLED
          ? {
              cancelledBy: UserRole.ADMIN,
              cancellationReason: data.cancellationReason ?? 'Cancelled by admin',
            }
          : {}),
      },
    });

    if (
      data.bookingStatus &&
      [BookingStatus.CANCELLED, BookingStatus.CLOSED, BookingStatus.PAYMENT_CONFIRMED].includes(
        data.bookingStatus,
      ) &&
      booking.providerId
    ) {
      await tx.provider.updateMany({
        where: { id: booking.providerId, currentBookingId: bookingId },
        data: { currentBookingId: null },
      });
    }

    if (data.bookingStatus && data.bookingStatus !== currentStatus) {
      await tx.bookingEvent.create({
        data: {
          bookingId,
          fromStatus: currentStatus,
          toStatus: data.bookingStatus,
          actorId,
          actorRole: UserRole.ADMIN,
          metadata: { notes: data.notes ?? null },
        },
      });
    }

    await tx.auditLog.create({
      data: {
        actorId,
        action: 'BOOKING_ADMIN_UPDATE',
        entityType: 'Booking',
        entityId: bookingId,
        payload: {
          fromStatus: currentStatus,
          toStatus: data.bookingStatus ?? currentStatus,
          notes: data.notes ?? null,
        },
      },
    });

    return next;
  });

  if (data.bookingStatus) {
    emitToRoom(`booking:${bookingId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
      bookingId,
      bookingStatus: data.bookingStatus,
    });
  }

  return updated;
}

export async function assignBookingManually(
  bookingId: string,
  providerId: string,
  actorId: string,
) {
  const [booking, provider] = await Promise.all([
    prisma.booking.findUnique({ where: { id: bookingId } }),
    prisma.provider.findUnique({
      where: { id: providerId },
      include: { user: { select: { id: true, name: true } } },
    }),
  ]);

  if (!booking) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  }

  if (!provider) {
    throw new AppError(404, 'PROVIDER_NOT_FOUND', 'Provider not found');
  }

  if (provider.verificationStatus !== VerificationStatus.VERIFIED) {
    throw new AppError(400, 'PROVIDER_NOT_VERIFIED', 'Cannot assign an unverified provider');
  }

  const currentStatus = booking.bookingStatus as BookingStatus;
  assertValidBookingTransition(currentStatus, BookingStatus.ACCEPTED);

  const updated = await prisma.$transaction(async (tx) => {
    await tx.bookingOffer.updateMany({
      where: { bookingId, status: OfferStatus.PENDING },
      data: { status: OfferStatus.EXPIRED },
    });

    const next = await tx.booking.update({
      where: { id: bookingId },
      data: {
        providerId: provider.id,
        bookingStatus: BookingStatus.ACCEPTED,
      },
      include: {
        provider: {
          include: { user: { select: { id: true, name: true, phone: true } } },
        },
        customer: { select: { id: true, name: true, phone: true } },
        service: true,
        category: true,
      },
    });

    if (booking.bookingType === BookingType.INSTANT) {
      await tx.provider.update({
        where: { id: provider.id },
        data: { currentBookingId: bookingId },
      });
    }

    await tx.bookingEvent.create({
      data: {
        bookingId,
        fromStatus: currentStatus,
        toStatus: BookingStatus.ACCEPTED,
        actorId,
        actorRole: UserRole.ADMIN,
        metadata: { manualAssign: true, providerId: provider.id },
      },
    });

    await tx.auditLog.create({
      data: {
        actorId,
        action: 'BOOKING_MANUAL_ASSIGN',
        entityType: 'Booking',
        entityId: bookingId,
        payload: { providerId: provider.id, previousStatus: currentStatus },
      },
    });

    return next;
  });

  const payload = {
    bookingId,
    bookingStatus: BookingStatus.ACCEPTED,
    providerId: provider.id,
    providerName: provider.user.name,
  };

  const { startOtp: _otp, ...sanitizedUpdated } = updated;

  emitToRoom(`booking:${bookingId}`, SOCKET_EVENTS.BOOKING_ASSIGNED, payload);
  emitToRoom(`user:${booking.customerId}`, SOCKET_EVENTS.BOOKING_ASSIGNED, payload);
  emitToRoom(`provider:${provider.id}`, SOCKET_EVENTS.BOOKING_ASSIGNED, sanitizedUpdated);

  return updated;
}

export async function listCommissions() {
  return prisma.category.findMany({
    select: {
      id: true,
      name: true,
      slug: true,
      commissionPercent: true,
      isActive: true,
      updatedAt: true,
    },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  });
}

export async function updateCategoryCommission(
  categoryId: string,
  commissionPercent: number,
  actorId: string,
) {
  const category = await prisma.category.findUnique({ where: { id: categoryId } });
  if (!category) {
    throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.category.update({
      where: { id: categoryId },
      data: { commissionPercent },
      select: {
        id: true,
        name: true,
        slug: true,
        commissionPercent: true,
        isActive: true,
        updatedAt: true,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId,
        action: 'COMMISSION_UPDATED',
        entityType: 'Category',
        entityId: categoryId,
        payload: {
          previousPercent: category.commissionPercent,
          newPercent: commissionPercent,
        },
      },
    });

    return updated;
  });
}

export async function resetCategoryCommission(categoryId: string, actorId: string) {
  return updateCategoryCommission(
    categoryId,
    PLATFORM_CONSTANTS.DEFAULT_COMMISSION_PERCENT,
    actorId,
  );
}

export async function listTransactions(query: {
  page: number;
  limit: number;
  type: 'payments' | 'ledger' | 'payouts';
}) {
  const skip = (query.page - 1) * query.limit;

  if (query.type === 'ledger') {
    const [items, total] = await Promise.all([
      prisma.commissionLedger.findMany({
        skip,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
        include: {
          provider: {
            select: { id: true, user: { select: { id: true, name: true, phone: true } } },
          },
          booking: { select: { id: true, paymentMethod: true, finalAmountPaise: true } },
        },
      }),
      prisma.commissionLedger.count(),
    ]);
    return { type: 'ledger', items, total, page: query.page, limit: query.limit };
  }

  if (query.type === 'payouts') {
    const [items, total] = await Promise.all([
      prisma.payout.findMany({
        skip,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
        include: {
          provider: {
            select: { id: true, user: { select: { id: true, name: true, phone: true } } },
          },
        },
      }),
      prisma.payout.count(),
    ]);
    return { type: 'payouts', items, total, page: query.page, limit: query.limit };
  }

  const [items, total] = await Promise.all([
    prisma.payment.findMany({
      skip,
      take: query.limit,
      orderBy: { createdAt: 'desc' },
      include: {
        booking: {
          select: {
            id: true,
            bookingStatus: true,
            customer: { select: { id: true, name: true, phone: true } },
            provider: {
              select: { id: true, user: { select: { id: true, name: true } } },
            },
          },
        },
      },
    }),
    prisma.payment.count(),
  ]);

  return { type: 'payments', items, total, page: query.page, limit: query.limit };
}

export async function listSupportTickets(query: {
  page: number;
  limit: number;
  status?: TicketStatus;
}) {
  const where: Prisma.SupportTicketWhereInput = query.status ? { status: query.status } : {};
  const skip = (query.page - 1) * query.limit;

  const [items, total] = await Promise.all([
    prisma.supportTicket.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: { createdAt: 'desc' },
      include: {
        reporter: { select: { id: true, name: true, phone: true, role: true } },
        booking: { select: { id: true, bookingStatus: true, paymentStatus: true } },
      },
    }),
    prisma.supportTicket.count({ where }),
  ]);

  return { items, total, page: query.page, limit: query.limit };
}

export async function updateSupportTicket(
  ticketId: string,
  actorId: string,
  data: { status: TicketStatus; resolution?: string },
) {
  const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId } });
  if (!ticket) {
    throw new AppError(404, 'TICKET_NOT_FOUND', 'Support ticket not found');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.supportTicket.update({
      where: { id: ticketId },
      data: {
        status: data.status,
        ...(data.resolution !== undefined ? { resolution: data.resolution } : {}),
      },
    });

    await tx.auditLog.create({
      data: {
        actorId,
        action: 'SUPPORT_TICKET_UPDATED',
        entityType: 'SupportTicket',
        entityId: ticketId,
        payload: {
          previousStatus: ticket.status,
          newStatus: data.status,
          resolution: data.resolution ?? null,
        },
      },
    });

    return updated;
  });
}

export async function listAuditLogs(query: { page: number; limit: number }) {
  const skip = (query.page - 1) * query.limit;
  const [items, total] = await Promise.all([
    prisma.auditLog.findMany({
      skip,
      take: query.limit,
      orderBy: { createdAt: 'desc' },
      include: {
        actor: { select: { id: true, name: true, phone: true, role: true } },
      },
    }),
    prisma.auditLog.count(),
  ]);

  return { items, total, page: query.page, limit: query.limit };
}

export async function createSupportTicket(
  reporterId: string,
  data: { bookingId?: string; subject: string; message: string },
) {
  if (data.bookingId) {
    const booking = await prisma.booking.findUnique({ where: { id: data.bookingId } });
    if (!booking) {
      throw new AppError(404, 'BOOKING_NOT_FOUND', 'Referenced booking not found');
    }
  }

  return prisma.supportTicket.create({
    data: {
      reporterId,
      bookingId: data.bookingId ?? null,
      subject: data.subject,
      message: data.message,
      status: TicketStatus.OPEN,
    },
  });
}

export async function listMySupportTickets(reporterId: string) {
  return prisma.supportTicket.findMany({
    where: { reporterId },
    orderBy: { createdAt: 'desc' },
  });
}
