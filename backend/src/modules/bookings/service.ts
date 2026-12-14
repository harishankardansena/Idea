import {
  BookingStatus,
  BookingType,
  OfferStatus,
  PLATFORM_CONSTANTS,
  PaymentMethod,
  PaymentStatus,
  PricingType,
  QuotationStatus,
  SOCKET_EVENTS,
  UserRole,
  VerificationStatus,
} from '@chs/shared';
import { prisma } from '../../config/database';
import { AppError } from '../../middleware/errorHandler';
import {
  assertValidBookingTransition,
  calculateCashLedgerImpact,
  calculateCommissionAndPayout,
  generateStartOtp,
} from '../../utils/bookingUtils';
import { emitToRoom } from '../../utils/socketEmitter';
import { dispatchOfferBatch } from '../matching/service';

const LATE_CANCEL_STATUSES: BookingStatus[] = [
  BookingStatus.ACCEPTED,
  BookingStatus.PROVIDER_EN_ROUTE,
  BookingStatus.ARRIVED,
  BookingStatus.REVISION_PENDING,
];

function sanitizeBookingForActor<T extends { startOtp?: string }>(
  booking: T,
  actorRole: UserRole,
): T {
  if (actorRole === UserRole.PROVIDER) {
    const copy = { ...booking };
    delete copy.startOtp;
    return copy;
  }
  return booking;
}

export async function createBooking(
  customerId: string,
  data: {
    cityId: string;
    categoryId: string;
    serviceId: string;
    bookingType: BookingType;
    scheduledAt?: string;
    customerAddress: string;
    latitude: number;
    longitude: number;
    description?: string;
    photoKeys: string[];
    paymentMethod: PaymentMethod;
  },
) {
  const [zone, category, service] = await Promise.all([
    prisma.serviceZone.findUnique({ where: { id: data.cityId } }),
    prisma.category.findUnique({ where: { id: data.categoryId } }),
    prisma.service.findUnique({ where: { id: data.serviceId } }),
  ]);

  if (!zone || !zone.isActive) {
    throw new AppError(400, 'ZONE_UNAVAILABLE', 'Selected city/zone is not currently active');
  }

  if (!category || !category.isActive) {
    throw new AppError(400, 'CATEGORY_UNAVAILABLE', 'Selected service category is not active');
  }

  if (!service || !service.isActive || service.categoryId !== category.id) {
    throw new AppError(
      400,
      'SERVICE_UNAVAILABLE',
      'Selected service is not active or does not belong to the chosen category',
    );
  }

  let scheduledDate: Date | null = null;
  if (data.bookingType === BookingType.SCHEDULED) {
    scheduledDate = new Date(data.scheduledAt!);
    if (Number.isNaN(scheduledDate.getTime()) || scheduledDate.getTime() <= Date.now()) {
      throw new AppError(400, 'INVALID_SCHEDULE_TIME', 'Scheduled time must be in the future');
    }
  }

  const targetStatus =
    service.pricingType === PricingType.QUOTATION
      ? BookingStatus.QUOTATION_OPEN
      : data.bookingType === BookingType.SCHEDULED
        ? BookingStatus.SCHEDULED
        : BookingStatus.MATCHING;

  assertValidBookingTransition(BookingStatus.REQUESTED, targetStatus);

  const startOtp = generateStartOtp();
  const initialQuotedAmount =
    service.pricingType === PricingType.FIXED
      ? service.basePricePaise
      : service.inspectionFeePaise;

  const booking = await prisma.$transaction(async (tx) => {
    const created = await tx.booking.create({
      data: {
        customerId,
        cityId: zone.id,
        categoryId: category.id,
        serviceId: service.id,
        bookingType: data.bookingType,
        pricingType: service.pricingType,
        scheduledAt: scheduledDate,
        estimatedMinutes: service.estimatedMinutes,
        customerAddress: data.customerAddress,
        latitude: data.latitude,
        longitude: data.longitude,
        description: data.description ?? null,
        photoKeys: data.photoKeys,
        startOtp,
        quotedAmountPaise: initialQuotedAmount,
        paymentMethod: data.paymentMethod,
        paymentStatus: PaymentStatus.PENDING,
        bookingStatus: targetStatus,
      },
      include: {
        service: true,
        category: true,
        city: true,
      },
    });

    await tx.bookingEvent.createMany({
      data: [
        {
          bookingId: created.id,
          fromStatus: null,
          toStatus: BookingStatus.REQUESTED,
          actorId: customerId,
          actorRole: UserRole.CUSTOMER,
        },
        {
          bookingId: created.id,
          fromStatus: BookingStatus.REQUESTED,
          toStatus: targetStatus,
          actorId: customerId,
          actorRole: UserRole.CUSTOMER,
        },
      ],
    });

    return created;
  });

  emitToRoom(`user:${customerId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
    bookingId: booking.id,
    bookingStatus: booking.bookingStatus,
  });

  if (targetStatus === BookingStatus.MATCHING || targetStatus === BookingStatus.SCHEDULED) {
    await dispatchOfferBatch(booking.id, 1);
  }

  return booking;
}

export async function listBookings(
  actor: { id: string; role: UserRole; providerId?: string },
  query: { status?: BookingStatus; page: number; limit: number },
) {
  const where: Record<string, unknown> = {};

  if (actor.role === UserRole.CUSTOMER) {
    where.customerId = actor.id;
  } else if (actor.role === UserRole.PROVIDER) {
    if (!actor.providerId) {
      return { items: [], total: 0, page: query.page, limit: query.limit };
    }
    where.providerId = actor.providerId;
  }

  if (query.status) {
    where.bookingStatus = query.status;
  }

  const skip = (query.page - 1) * query.limit;

  const [items, total] = await Promise.all([
    prisma.booking.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: { createdAt: 'desc' },
      include: {
        service: { select: { id: true, name: true, pricingType: true } },
        category: { select: { id: true, name: true, slug: true } },
        city: { select: { id: true, name: true, city: true } },
        customer: { select: { id: true, name: true, phone: true } },
        provider: {
          select: {
            id: true,
            rating: true,
            user: { select: { id: true, name: true, phone: true } },
          },
        },
      },
    }),
    prisma.booking.count({ where }),
  ]);

  return {
    items: items.map((item) => sanitizeBookingForActor(item, actor.role)),
    total,
    page: query.page,
    limit: query.limit,
  };
}

export async function getBookingById(
  bookingId: string,
  actor: { id: string; role: UserRole; providerId?: string },
) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      service: true,
      category: true,
      city: true,
      customer: { select: { id: true, name: true, phone: true, profileImageKey: true } },
      provider: {
        include: {
          user: { select: { id: true, name: true, phone: true, profileImageKey: true } },
        },
      },
      events: { orderBy: { createdAt: 'asc' } },
      quotations: {
        orderBy: { createdAt: 'desc' },
        include: {
          provider: {
            select: {
              id: true,
              rating: true,
              completedJobs: true,
              user: { select: { id: true, name: true } },
            },
          },
        },
      },
      payments: { orderBy: { createdAt: 'desc' } },
      review: true,
    },
  });

  if (!booking) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  }

  if (actor.role !== UserRole.ADMIN) {
    const isCustomer = booking.customerId === actor.id;
    const isAssignedProvider = Boolean(actor.providerId && booking.providerId === actor.providerId);

    let isEligibleQuotationProvider = false;
    if (
      actor.role === UserRole.PROVIDER &&
      actor.providerId &&
      (booking.bookingStatus === BookingStatus.QUOTATION_OPEN ||
        booking.bookingStatus === BookingStatus.QUOTES_RECEIVED)
    ) {
      const provider = await prisma.provider.findUnique({
        where: { id: actor.providerId },
        include: { categories: true },
      });
      if (
        provider &&
        provider.verificationStatus === VerificationStatus.VERIFIED &&
        provider.activeCityId === booking.cityId &&
        provider.categories.some((c) => c.categoryId === booking.categoryId)
      ) {
        isEligibleQuotationProvider = true;
      }
    }

    if (!isCustomer && !isAssignedProvider && !isEligibleQuotationProvider) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have access to this booking');
    }
  }

  return sanitizeBookingForActor(booking, actor.role);
}

export async function cancelBooking(
  bookingId: string,
  actor: { id: string; role: UserRole; providerId?: string },
  reason?: string,
) {
  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!booking) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  }

  const isCustomer = booking.customerId === actor.id;
  const isAssignedProvider = Boolean(actor.providerId && booking.providerId === actor.providerId);
  if (actor.role !== UserRole.ADMIN && !isCustomer && !isAssignedProvider) {
    throw new AppError(403, 'FORBIDDEN', 'You are not authorized to cancel this booking');
  }

  const currentStatus = booking.bookingStatus as BookingStatus;
  assertValidBookingTransition(currentStatus, BookingStatus.CANCELLED);

  const shouldApplyCancelFee =
    actor.role === UserRole.CUSTOMER && LATE_CANCEL_STATUSES.includes(currentStatus);

  const cancellationFeePaise = shouldApplyCancelFee
    ? PLATFORM_CONSTANTS.DEFAULT_LATE_CANCEL_FEE_PAISE
    : 0;

  const updated = await prisma.$transaction(async (tx) => {
    const cancelled = await tx.booking.update({
      where: { id: bookingId },
      data: {
        bookingStatus: BookingStatus.CANCELLED,
        cancelledBy: actor.role,
        cancellationReason: reason ?? null,
        cancellationFeePaise,
      },
    });

    await tx.bookingOffer.updateMany({
      where: { bookingId, status: OfferStatus.PENDING },
      data: { status: OfferStatus.EXPIRED },
    });

    await tx.quotation.updateMany({
      where: { bookingId, status: QuotationStatus.PENDING },
      data: { status: QuotationStatus.EXPIRED },
    });

    if (booking.providerId) {
      await tx.provider.updateMany({
        where: { id: booking.providerId, currentBookingId: bookingId },
        data: { currentBookingId: null },
      });
    }

    await tx.bookingEvent.create({
      data: {
        bookingId,
        fromStatus: currentStatus,
        toStatus: BookingStatus.CANCELLED,
        actorId: actor.id,
        actorRole: actor.role,
        metadata: {
          reason: reason ?? null,
          cancellationFeePaise,
        },
      },
    });

    return cancelled;
  });

  emitToRoom(`booking:${bookingId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
    bookingId,
    bookingStatus: BookingStatus.CANCELLED,
    cancelledBy: actor.role,
    cancellationFeePaise,
  });
  emitToRoom(`user:${booking.customerId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
    bookingId,
    bookingStatus: BookingStatus.CANCELLED,
  });
  if (booking.providerId) {
    emitToRoom(`provider:${booking.providerId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
      bookingId,
      bookingStatus: BookingStatus.CANCELLED,
    });
  }

  return sanitizeBookingForActor(updated, actor.role);
}

async function getAssignedProviderBooking(bookingId: string, userId: string) {
  const provider = await prisma.provider.findUnique({ where: { userId } });
  if (!provider) {
    throw new AppError(404, 'PROVIDER_NOT_FOUND', 'Provider profile not found');
  }

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { category: true, service: true },
  });

  if (!booking) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  }

  if (booking.providerId !== provider.id) {
    throw new AppError(403, 'FORBIDDEN', 'This booking is not assigned to you');
  }

  return { booking, provider };
}

export async function markProviderEnRoute(bookingId: string, userId: string) {
  const { booking, provider } = await getAssignedProviderBooking(bookingId, userId);
  const currentStatus = booking.bookingStatus as BookingStatus;
  assertValidBookingTransition(currentStatus, BookingStatus.PROVIDER_EN_ROUTE);

  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.booking.update({
      where: { id: bookingId },
      data: { bookingStatus: BookingStatus.PROVIDER_EN_ROUTE },
    });

    await tx.provider.update({
      where: { id: provider.id },
      data: { currentBookingId: bookingId },
    });

    await tx.bookingEvent.create({
      data: {
        bookingId,
        fromStatus: currentStatus,
        toStatus: BookingStatus.PROVIDER_EN_ROUTE,
        actorId: userId,
        actorRole: UserRole.PROVIDER,
      },
    });

    return next;
  });

  emitToRoom(`booking:${bookingId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
    bookingId,
    bookingStatus: BookingStatus.PROVIDER_EN_ROUTE,
  });
  emitToRoom(`user:${booking.customerId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
    bookingId,
    bookingStatus: BookingStatus.PROVIDER_EN_ROUTE,
  });

  return sanitizeBookingForActor(updated, UserRole.PROVIDER);
}

export async function markProviderArrived(bookingId: string, userId: string) {
  const { booking, provider } = await getAssignedProviderBooking(bookingId, userId);
  const currentStatus = booking.bookingStatus as BookingStatus;
  assertValidBookingTransition(currentStatus, BookingStatus.ARRIVED);

  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.booking.update({
      where: { id: bookingId },
      data: { bookingStatus: BookingStatus.ARRIVED },
    });

    if (!provider.currentBookingId) {
      await tx.provider.update({
        where: { id: provider.id },
        data: { currentBookingId: bookingId },
      });
    }

    await tx.bookingEvent.create({
      data: {
        bookingId,
        fromStatus: currentStatus,
        toStatus: BookingStatus.ARRIVED,
        actorId: userId,
        actorRole: UserRole.PROVIDER,
      },
    });

    return next;
  });

  emitToRoom(`booking:${bookingId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
    bookingId,
    bookingStatus: BookingStatus.ARRIVED,
  });
  emitToRoom(`user:${booking.customerId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
    bookingId,
    bookingStatus: BookingStatus.ARRIVED,
  });

  return sanitizeBookingForActor(updated, UserRole.PROVIDER);
}

export async function startBookingWithOtp(bookingId: string, userId: string, otp: string) {
  const { booking } = await getAssignedProviderBooking(bookingId, userId);
  const currentStatus = booking.bookingStatus as BookingStatus;
  assertValidBookingTransition(currentStatus, BookingStatus.IN_PROGRESS);

  if (booking.startOtp !== otp) {
    throw new AppError(400, 'INVALID_START_OTP', 'The start OTP provided does not match');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.booking.update({
      where: { id: bookingId },
      data: { bookingStatus: BookingStatus.IN_PROGRESS },
    });

    await tx.bookingEvent.create({
      data: {
        bookingId,
        fromStatus: currentStatus,
        toStatus: BookingStatus.IN_PROGRESS,
        actorId: userId,
        actorRole: UserRole.PROVIDER,
      },
    });

    return next;
  });

  emitToRoom(`booking:${bookingId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
    bookingId,
    bookingStatus: BookingStatus.IN_PROGRESS,
  });
  emitToRoom(`user:${booking.customerId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
    bookingId,
    bookingStatus: BookingStatus.IN_PROGRESS,
  });

  return sanitizeBookingForActor(updated, UserRole.PROVIDER);
}

export async function requestExtraWork(
  bookingId: string,
  userId: string,
  data: { extraWorkAmountPaise: number; extraWorkDescription: string },
) {
  const { booking } = await getAssignedProviderBooking(bookingId, userId);
  const currentStatus = booking.bookingStatus as BookingStatus;
  assertValidBookingTransition(currentStatus, BookingStatus.REVISION_PENDING);

  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.booking.update({
      where: { id: bookingId },
      data: {
        bookingStatus: BookingStatus.REVISION_PENDING,
        extraWorkAmountPaise: data.extraWorkAmountPaise,
        extraWorkDescription: data.extraWorkDescription,
      },
    });

    await tx.bookingEvent.create({
      data: {
        bookingId,
        fromStatus: currentStatus,
        toStatus: BookingStatus.REVISION_PENDING,
        actorId: userId,
        actorRole: UserRole.PROVIDER,
        metadata: {
          extraWorkAmountPaise: data.extraWorkAmountPaise,
          extraWorkDescription: data.extraWorkDescription,
        },
      },
    });

    return next;
  });

  const payload = {
    bookingId,
    bookingStatus: BookingStatus.REVISION_PENDING,
    extraWorkAmountPaise: data.extraWorkAmountPaise,
    extraWorkDescription: data.extraWorkDescription,
  };

  emitToRoom(`booking:${bookingId}`, SOCKET_EVENTS.EXTRA_WORK_REQUESTED, payload);
  emitToRoom(`user:${booking.customerId}`, SOCKET_EVENTS.EXTRA_WORK_REQUESTED, payload);
  emitToRoom(`booking:${bookingId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
    bookingId,
    bookingStatus: BookingStatus.REVISION_PENDING,
  });

  return sanitizeBookingForActor(updated, UserRole.PROVIDER);
}

export async function respondToExtraWork(
  bookingId: string,
  customerId: string,
  approved: boolean,
) {
  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!booking) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  }

  if (booking.customerId !== customerId) {
    throw new AppError(403, 'FORBIDDEN', 'Only the booking customer can respond to extra work');
  }

  const currentStatus = booking.bookingStatus as BookingStatus;
  assertValidBookingTransition(currentStatus, BookingStatus.IN_PROGRESS);

  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.booking.update({
      where: { id: bookingId },
      data: {
        bookingStatus: BookingStatus.IN_PROGRESS,
        ...(approved
          ? {}
          : {
              extraWorkAmountPaise: null,
              extraWorkDescription: null,
            }),
      },
    });

    await tx.bookingEvent.create({
      data: {
        bookingId,
        fromStatus: currentStatus,
        toStatus: BookingStatus.IN_PROGRESS,
        actorId: customerId,
        actorRole: UserRole.CUSTOMER,
        metadata: {
          approved,
          extraWorkAmountPaise: approved ? booking.extraWorkAmountPaise : 0,
        },
      },
    });

    return next;
  });

  const payload = {
    bookingId,
    bookingStatus: BookingStatus.IN_PROGRESS,
    approved,
    extraWorkAmountPaise: updated.extraWorkAmountPaise,
  };

  emitToRoom(`booking:${bookingId}`, SOCKET_EVENTS.EXTRA_WORK_RESPONDED, payload);
  if (booking.providerId) {
    emitToRoom(`provider:${booking.providerId}`, SOCKET_EVENTS.EXTRA_WORK_RESPONDED, payload);
  }
  emitToRoom(`booking:${bookingId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
    bookingId,
    bookingStatus: BookingStatus.IN_PROGRESS,
  });

  return updated;
}

export async function completeBooking(
  bookingId: string,
  userId: string,
  input?: { finalAmountPaise?: number },
) {
  const { booking, provider } = await getAssignedProviderBooking(bookingId, userId);
  const currentStatus = booking.bookingStatus as BookingStatus;
  assertValidBookingTransition(currentStatus, BookingStatus.COMPLETED);

  const computedBase = booking.quotedAmountPaise ?? booking.service.basePricePaise;
  const computedFinal = computedBase + (booking.extraWorkAmountPaise ?? 0);
  const finalAmountPaise =
    input?.finalAmountPaise !== undefined ? input.finalAmountPaise : computedFinal;

  const { platformCommissionPaise } = calculateCommissionAndPayout(
    finalAmountPaise,
    booking.category.commissionPercent,
  );

  const updated = await prisma.$transaction(async (tx) => {
    const completed = await tx.booking.update({
      where: { id: bookingId },
      data: {
        finalAmountPaise,
        platformCommissionPaise,
        bookingStatus: BookingStatus.COMPLETED,
        completedAt: new Date(),
      },
    });

    const cashImpact =
      booking.paymentMethod === PaymentMethod.CASH
        ? calculateCashLedgerImpact(finalAmountPaise, booking.category.commissionPercent)
        : null;

    await tx.provider.update({
      where: { id: provider.id },
      data: {
        completedJobs: { increment: 1 },
        ...(provider.currentBookingId === bookingId ? { currentBookingId: null } : {}),
        ...(cashImpact && cashImpact.ledgerDeltaPaise !== 0
          ? { ledgerBalancePaise: { increment: cashImpact.ledgerDeltaPaise } }
          : {}),
      },
    });

    if (cashImpact && cashImpact.ledgerDeltaPaise !== 0) {
      await tx.commissionLedger.create({
        data: {
          providerId: provider.id,
          bookingId,
          entryType: 'CASH_COMMISSION_DEBIT',
          amountPaise: cashImpact.ledgerDeltaPaise,
          description: `Platform commission (${booking.category.commissionPercent}%) for cash booking ${bookingId}`,
        },
      });
    }

    await tx.bookingEvent.create({
      data: {
        bookingId,
        fromStatus: currentStatus,
        toStatus: BookingStatus.COMPLETED,
        actorId: userId,
        actorRole: UserRole.PROVIDER,
        metadata: {
          finalAmountPaise,
          platformCommissionPaise,
          paymentMethod: booking.paymentMethod,
        },
      },
    });

    return completed;
  });

  emitToRoom(`booking:${bookingId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
    bookingId,
    bookingStatus: BookingStatus.COMPLETED,
    finalAmountPaise,
    platformCommissionPaise,
  });
  emitToRoom(`user:${booking.customerId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
    bookingId,
    bookingStatus: BookingStatus.COMPLETED,
    finalAmountPaise,
  });

  return sanitizeBookingForActor(updated, UserRole.PROVIDER);
}

export async function confirmBookingCompletion(bookingId: string, customerId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { payments: true },
  });

  if (!booking) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  }

  if (booking.customerId !== customerId) {
    throw new AppError(403, 'FORBIDDEN', 'Only the booking customer can confirm completion');
  }

  const currentStatus = booking.bookingStatus as BookingStatus;
  assertValidBookingTransition(currentStatus, BookingStatus.PAYMENT_CONFIRMED);

  if (
    booking.paymentMethod === PaymentMethod.ONLINE &&
    booking.paymentStatus !== PaymentStatus.PAID
  ) {
    throw new AppError(
      400,
      'ONLINE_PAYMENT_REQUIRED',
      'Online payment must be completed before confirming completion',
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (booking.paymentMethod === PaymentMethod.CASH) {
      const existingPaid = booking.payments.some((p) => p.status === PaymentStatus.PAID);
      if (!existingPaid) {
        await tx.payment.create({
          data: {
            bookingId,
            method: PaymentMethod.CASH,
            amountPaise: booking.finalAmountPaise ?? booking.quotedAmountPaise ?? 0,
            status: PaymentStatus.PAID,
            paidAt: new Date(),
          },
        });
      }
    }

    const next = await tx.booking.update({
      where: { id: bookingId },
      data: {
        bookingStatus: BookingStatus.PAYMENT_CONFIRMED,
        paymentStatus: PaymentStatus.PAID,
      },
    });

    await tx.bookingEvent.create({
      data: {
        bookingId,
        fromStatus: currentStatus,
        toStatus: BookingStatus.PAYMENT_CONFIRMED,
        actorId: customerId,
        actorRole: UserRole.CUSTOMER,
      },
    });

    return next;
  });

  emitToRoom(`booking:${bookingId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
    bookingId,
    bookingStatus: BookingStatus.PAYMENT_CONFIRMED,
    paymentStatus: PaymentStatus.PAID,
  });
  if (booking.providerId) {
    emitToRoom(`provider:${booking.providerId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
      bookingId,
      bookingStatus: BookingStatus.PAYMENT_CONFIRMED,
    });
  }

  return updated;
}

export async function reviewBooking(
  bookingId: string,
  customerId: string,
  data: { rating: number; comment?: string },
) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { review: true, provider: true },
  });

  if (!booking) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  }

  if (booking.customerId !== customerId) {
    throw new AppError(403, 'FORBIDDEN', 'Only the booking customer can submit a review');
  }

  if (!booking.providerId || !booking.provider) {
    throw new AppError(400, 'NO_PROVIDER_ASSIGNED', 'Booking has no assigned provider to review');
  }

  const reviewableStatuses: BookingStatus[] = [
    BookingStatus.COMPLETED,
    BookingStatus.PAYMENT_CONFIRMED,
    BookingStatus.CLOSED,
  ];
  if (!reviewableStatuses.includes(booking.bookingStatus as BookingStatus)) {
    throw new AppError(
      400,
      'BOOKING_NOT_REVIEWABLE',
      'Booking can only be reviewed after completion',
    );
  }

  if (booking.review) {
    throw new AppError(409, 'REVIEW_ALREADY_EXISTS', 'A review has already been submitted');
  }

  const result = await prisma.$transaction(async (tx) => {
    const review = await tx.review.create({
      data: {
        bookingId,
        customerId,
        providerId: booking.providerId!,
        rating: data.rating,
        comment: data.comment ?? null,
      },
    });

    const newTotalRatings = booking.provider!.totalRatings + 1;
    const newRating = Number(
      (
        (booking.provider!.rating * booking.provider!.totalRatings + data.rating) /
        newTotalRatings
      ).toFixed(2),
    );

    await tx.provider.update({
      where: { id: booking.providerId! },
      data: {
        rating: newRating,
        totalRatings: newTotalRatings,
      },
    });

    if (booking.bookingStatus === BookingStatus.PAYMENT_CONFIRMED) {
      assertValidBookingTransition(BookingStatus.PAYMENT_CONFIRMED, BookingStatus.CLOSED);
      await tx.booking.update({
        where: { id: bookingId },
        data: { bookingStatus: BookingStatus.CLOSED },
      });
      await tx.bookingEvent.create({
        data: {
          bookingId,
          fromStatus: BookingStatus.PAYMENT_CONFIRMED,
          toStatus: BookingStatus.CLOSED,
          actorId: customerId,
          actorRole: UserRole.CUSTOMER,
          metadata: { reviewId: review.id, rating: data.rating },
        },
      });
    }

    return review;
  });

  if (booking.bookingStatus === BookingStatus.PAYMENT_CONFIRMED) {
    emitToRoom(`booking:${bookingId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
      bookingId,
      bookingStatus: BookingStatus.CLOSED,
    });
  }

  return result;
}
