import { Queue, Worker } from 'bullmq';
import {
  BookingStatus,
  BookingType,
  OfferStatus,
  PLATFORM_CONSTANTS,
  PaymentMethod,
  SOCKET_EVENTS,
  UserRole,
  VerificationStatus,
} from '@chs/shared';
import { prisma } from '../../config/database';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { createBullMqConnection } from '../../config/redis';
import { AppError } from '../../middleware/errorHandler';
import {
  SCHEDULED_CONFLICT_STATUSES,
  assertValidBookingTransition,
  canTransitionBookingStatus,
  intervalsOverlap,
  isProviderEligibleForCashJob,
} from '../../utils/bookingUtils';
import { calculateDistanceKm } from '../../utils/geo';
import { emitToRoom } from '../../utils/socketEmitter';

const OFFER_EXPIRY_QUEUE_NAME = 'booking-offer-expiry';

interface OfferExpiryJobData {
  bookingId: string;
  batchNumber: number;
}

let offerExpiryQueue: Queue<OfferExpiryJobData> | null = null;
let offerExpiryWorker: Worker<OfferExpiryJobData> | null = null;
const inMemoryTimers = new Map<string, NodeJS.Timeout>();

function getTimerKey(bookingId: string, batchNumber: number): string {
  return `${bookingId}:${batchNumber}`;
}

export function initMatchingQueue(): void {
  if (!env.REDIS_URL || offerExpiryQueue) {
    return;
  }

  const queueConnection = createBullMqConnection();
  const workerConnection = createBullMqConnection();

  if (!queueConnection || !workerConnection) {
    return;
  }

  offerExpiryQueue = new Queue<OfferExpiryJobData>(OFFER_EXPIRY_QUEUE_NAME, {
    connection: queueConnection,
  });

  offerExpiryWorker = new Worker<OfferExpiryJobData>(
    OFFER_EXPIRY_QUEUE_NAME,
    async (job) => {
      await expireAndExpandOfferBatch(job.data.bookingId, job.data.batchNumber);
    },
    { connection: workerConnection },
  );

  offerExpiryWorker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err }, 'Offer expiry job failed');
  });

  logger.info('BullMQ matching offer expiry worker initialized');
}

export async function shutdownMatchingQueue(): Promise<void> {
  for (const timer of inMemoryTimers.values()) {
    clearTimeout(timer);
  }
  inMemoryTimers.clear();

  if (offerExpiryWorker) {
    await offerExpiryWorker.close();
    offerExpiryWorker = null;
  }
  if (offerExpiryQueue) {
    await offerExpiryQueue.close();
    offerExpiryQueue = null;
  }
}

async function scheduleOfferBatchExpiry(bookingId: string, batchNumber: number): Promise<void> {
  const delayMs = PLATFORM_CONSTANTS.OFFER_TTL_SECONDS * 1000;

  if (offerExpiryQueue) {
    await offerExpiryQueue.add(
      'expire-batch',
      { bookingId, batchNumber },
      {
        delay: delayMs,
        jobId: `offer-expiry-${bookingId}-b${batchNumber}`,
        removeOnComplete: true,
        removeOnFail: 50,
      },
    );
    return;
  }

  const key = getTimerKey(bookingId, batchNumber);
  const existing = inMemoryTimers.get(key);
  if (existing) {
    clearTimeout(existing);
  }

  const timer = setTimeout(() => {
    inMemoryTimers.delete(key);
    void expireAndExpandOfferBatch(bookingId, batchNumber).catch((err) => {
      logger.error({ err, bookingId, batchNumber }, 'In-memory offer expiry handler failed');
    });
  }, delayMs);

  timer.unref();
  inMemoryTimers.set(key, timer);
}

export async function findEligibleProvidersForBooking(bookingId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      offers: { select: { providerId: true } },
    },
  });

  if (!booking) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  }

  const alreadyOfferedIds = new Set(booking.offers.map((o) => o.providerId));

  const candidateProviders = await prisma.provider.findMany({
    where: {
      activeCityId: booking.cityId,
      verificationStatus: VerificationStatus.VERIFIED,
      isOnline: true,
      latitude: { not: null },
      longitude: { not: null },
      ...(booking.bookingType === BookingType.INSTANT ? { currentBookingId: null } : {}),
      categories: {
        some: { categoryId: booking.categoryId },
      },
    },
    include: {
      user: { select: { id: true, name: true, phone: true } },
    },
  });

  const eligible: Array<{
    provider: (typeof candidateProviders)[number];
    distanceKm: number;
  }> = [];

  for (const provider of candidateProviders) {
    if (alreadyOfferedIds.has(provider.id)) {
      continue;
    }

    if (
      booking.paymentMethod === PaymentMethod.CASH &&
      !isProviderEligibleForCashJob(provider.ledgerBalancePaise)
    ) {
      continue;
    }

    const distanceKm = calculateDistanceKm(
      booking.latitude,
      booking.longitude,
      provider.latitude!,
      provider.longitude!,
    );

    if (distanceKm > provider.maxRadiusKm) {
      continue;
    }

    if (booking.bookingType === BookingType.SCHEDULED && booking.scheduledAt) {
      const existingBookings = await prisma.booking.findMany({
        where: {
          providerId: provider.id,
          bookingStatus: { in: SCHEDULED_CONFLICT_STATUSES },
          scheduledAt: { not: null },
        },
        select: {
          id: true,
          scheduledAt: true,
          estimatedMinutes: true,
        },
      });

      const hasConflict = existingBookings.some(
        (existing) =>
          existing.scheduledAt &&
          intervalsOverlap(
            existing.scheduledAt,
            existing.estimatedMinutes,
            booking.scheduledAt!,
            booking.estimatedMinutes,
            PLATFORM_CONSTANTS.SCHEDULED_BUFFER_MINUTES,
          ),
      );

      if (hasConflict) {
        continue;
      }
    }

    eligible.push({ provider, distanceKm });
  }

  eligible.sort((a, b) => {
    if (a.distanceKm !== b.distanceKm) {
      return a.distanceKm - b.distanceKm;
    }
    return b.provider.rating - a.provider.rating;
  });

  return eligible.slice(0, PLATFORM_CONSTANTS.OFFER_BATCH_SIZE);
}

export async function dispatchOfferBatch(
  bookingId: string,
  batchNumber: number = 1,
): Promise<{ dispatchedCount: number; noProviderFound: boolean }> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      service: true,
      category: true,
    },
  });

  if (!booking) {
    return { dispatchedCount: 0, noProviderFound: false };
  }

  const dispatchableStatuses: BookingStatus[] = [
    BookingStatus.MATCHING,
    BookingStatus.SCHEDULED,
  ];
  if (
    booking.providerId ||
    !dispatchableStatuses.includes(booking.bookingStatus as BookingStatus)
  ) {
    return { dispatchedCount: 0, noProviderFound: false };
  }

  const batch = await findEligibleProvidersForBooking(bookingId);

  if (batch.length === 0) {
    const pendingOffersCount = await prisma.bookingOffer.count({
      where: {
        bookingId,
        status: OfferStatus.PENDING,
        expiresAt: { gt: new Date() },
      },
    });

    if (
      pendingOffersCount === 0 &&
      booking.bookingStatus === BookingStatus.MATCHING &&
      canTransitionBookingStatus(BookingStatus.MATCHING, BookingStatus.NO_PROVIDER_FOUND)
    ) {
      await prisma.$transaction([
        prisma.booking.update({
          where: { id: bookingId },
          data: { bookingStatus: BookingStatus.NO_PROVIDER_FOUND },
        }),
        prisma.bookingEvent.create({
          data: {
            bookingId,
            fromStatus: BookingStatus.MATCHING,
            toStatus: BookingStatus.NO_PROVIDER_FOUND,
            metadata: { reason: 'No eligible providers available', lastBatch: batchNumber },
          },
        }),
      ]);

      emitToRoom(`booking:${bookingId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
        bookingId,
        bookingStatus: BookingStatus.NO_PROVIDER_FOUND,
      });
      emitToRoom(`user:${booking.customerId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
        bookingId,
        bookingStatus: BookingStatus.NO_PROVIDER_FOUND,
      });

      return { dispatchedCount: 0, noProviderFound: true };
    }

    return { dispatchedCount: 0, noProviderFound: false };
  }

  const expiresAt = new Date(Date.now() + PLATFORM_CONSTANTS.OFFER_TTL_SECONDS * 1000);

  const createdOffers = await prisma.$transaction(
    batch.map(({ provider }) =>
      prisma.bookingOffer.create({
        data: {
          bookingId,
          providerId: provider.id,
          batchNumber,
          status: OfferStatus.PENDING,
          expiresAt,
        },
      }),
    ),
  );

  for (let i = 0; i < createdOffers.length; i += 1) {
    const offer = createdOffers[i];
    const { provider, distanceKm } = batch[i];

    const { startOtp: _otp, ...bookingWithoutOtp } = booking;
    emitToRoom(`provider:${provider.id}`, SOCKET_EVENTS.OFFER_NEW, {
      id: offer.id,
      offerId: offer.id,
      bookingId,
      providerId: provider.id,
      batchNumber,
      status: offer.status,
      expiresAt: expiresAt.toISOString(),
      createdAt: offer.createdAt.toISOString(),
      distanceKm,
      booking: {
        ...bookingWithoutOtp,
        serviceName: booking.service.name,
        categoryName: booking.category.name,
      },
    });
  }

  await scheduleOfferBatchExpiry(bookingId, batchNumber);

  return { dispatchedCount: createdOffers.length, noProviderFound: false };
}

export async function expireAndExpandOfferBatch(
  bookingId: string,
  batchNumber: number,
): Promise<void> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: { id: true, bookingStatus: true, providerId: true },
  });

  if (!booking || booking.providerId) {
    return;
  }

  if (
    booking.bookingStatus !== BookingStatus.MATCHING &&
    booking.bookingStatus !== BookingStatus.SCHEDULED
  ) {
    return;
  }

  const pendingInBatch = await prisma.bookingOffer.findMany({
    where: {
      bookingId,
      batchNumber,
      status: OfferStatus.PENDING,
    },
    select: { id: true, providerId: true },
  });

  if (pendingInBatch.length > 0) {
    await prisma.bookingOffer.updateMany({
      where: {
        id: { in: pendingInBatch.map((o) => o.id) },
        status: OfferStatus.PENDING,
      },
      data: { status: OfferStatus.EXPIRED },
    });

    for (const offer of pendingInBatch) {
      emitToRoom(`provider:${offer.providerId}`, SOCKET_EVENTS.OFFER_EXPIRED, {
        offerId: offer.id,
        bookingId,
      });
    }
  }

  await dispatchOfferBatch(bookingId, batchNumber + 1);
}

export async function acceptOffer(userId: string, offerId: string) {
  const provider = await prisma.provider.findUnique({
    where: { userId },
    include: { user: { select: { id: true, name: true, phone: true } } },
  });

  if (!provider) {
    throw new AppError(404, 'PROVIDER_NOT_FOUND', 'Provider profile not found');
  }

  if (provider.verificationStatus !== VerificationStatus.VERIFIED) {
    throw new AppError(403, 'PROVIDER_NOT_VERIFIED', 'Only verified providers can accept offers');
  }

  const initialOffer = await prisma.bookingOffer.findUnique({
    where: { id: offerId },
  });

  if (!initialOffer || initialOffer.providerId !== provider.id) {
    throw new AppError(404, 'OFFER_NOT_FOUND', 'Offer not found');
  }

  const result = await prisma.$transaction(async (tx) => {
    const lockedRows = await tx.$queryRaw<
      Array<{
        id: string;
        customerId: string;
        providerId: string | null;
        bookingStatus: string;
        bookingType: string;
        scheduledAt: Date | null;
        estimatedMinutes: number;
      }>
    >`SELECT id, "customerId", "providerId", "bookingStatus", "bookingType", "scheduledAt", "estimatedMinutes"
      FROM bookings
      WHERE id = ${initialOffer.bookingId}
      FOR UPDATE`;

    const lockedBooking = lockedRows[0];
    if (!lockedBooking) {
      throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    }

    const offer = await tx.bookingOffer.findUnique({ where: { id: offerId } });
    if (!offer || offer.status !== OfferStatus.PENDING) {
      throw new AppError(409, 'OFFER_NO_LONGER_AVAILABLE', 'This offer is no longer available');
    }

    if (offer.expiresAt < new Date()) {
      await tx.bookingOffer.update({
        where: { id: offer.id },
        data: { status: OfferStatus.EXPIRED },
      });
      throw new AppError(410, 'OFFER_EXPIRED', 'This offer has expired');
    }

    if (lockedBooking.providerId !== null) {
      throw new AppError(409, 'BOOKING_ALREADY_ASSIGNED', 'Booking has already been claimed');
    }

    const currentStatus = lockedBooking.bookingStatus as BookingStatus;
    assertValidBookingTransition(currentStatus, BookingStatus.ACCEPTED);

    if (lockedBooking.bookingType === BookingType.INSTANT && provider.currentBookingId) {
      throw new AppError(
        409,
        'PROVIDER_BUSY',
        'You already have an active instant booking in progress',
      );
    }

    if (lockedBooking.bookingType === BookingType.SCHEDULED && lockedBooking.scheduledAt) {
      const existingBookings = await tx.booking.findMany({
        where: {
          providerId: provider.id,
          bookingStatus: { in: SCHEDULED_CONFLICT_STATUSES },
          scheduledAt: { not: null },
        },
        select: { scheduledAt: true, estimatedMinutes: true },
      });

      const conflict = existingBookings.some(
        (b) =>
          b.scheduledAt &&
          intervalsOverlap(
            b.scheduledAt,
            b.estimatedMinutes,
            lockedBooking.scheduledAt!,
            lockedBooking.estimatedMinutes,
            PLATFORM_CONSTANTS.SCHEDULED_BUFFER_MINUTES,
          ),
      );
      if (conflict) {
        throw new AppError(
          409,
          'SCHEDULE_CONFLICT',
          'This scheduled job overlaps with another booking in your schedule',
        );
      }
    }

    const otherPendingOffers = await tx.bookingOffer.findMany({
      where: {
        bookingId: lockedBooking.id,
        id: { not: offer.id },
        status: OfferStatus.PENDING,
      },
      select: { id: true, providerId: true },
    });

    await tx.bookingOffer.update({
      where: { id: offer.id },
      data: {
        status: OfferStatus.ACCEPTED,
        respondedAt: new Date(),
      },
    });

    if (otherPendingOffers.length > 0) {
      await tx.bookingOffer.updateMany({
        where: { id: { in: otherPendingOffers.map((o) => o.id) } },
        data: { status: OfferStatus.EXPIRED },
      });
    }

    const updatedBooking = await tx.booking.update({
      where: { id: lockedBooking.id },
      data: {
        providerId: provider.id,
        bookingStatus: BookingStatus.ACCEPTED,
      },
      include: {
        service: true,
        category: true,
        customer: { select: { id: true, name: true, phone: true } },
        provider: {
          include: {
            user: { select: { id: true, name: true, phone: true, profileImageKey: true } },
          },
        },
      },
    });

    if (lockedBooking.bookingType === BookingType.INSTANT) {
      await tx.provider.update({
        where: { id: provider.id },
        data: { currentBookingId: lockedBooking.id },
      });
    }

    await tx.bookingEvent.create({
      data: {
        bookingId: lockedBooking.id,
        fromStatus: currentStatus,
        toStatus: BookingStatus.ACCEPTED,
        actorId: userId,
        actorRole: UserRole.PROVIDER,
        metadata: { offerId: offer.id, providerId: provider.id },
      },
    });

    return {
      booking: updatedBooking,
      otherPendingOffers,
    };
  });

  const payload = {
    bookingId: result.booking.id,
    bookingStatus: result.booking.bookingStatus,
    providerId: provider.id,
    providerName: provider.user.name,
  };

  const { startOtp: _otp, ...sanitizedBooking } = result.booking;

  emitToRoom(`booking:${result.booking.id}`, SOCKET_EVENTS.BOOKING_ASSIGNED, payload);
  emitToRoom(`user:${result.booking.customerId}`, SOCKET_EVENTS.BOOKING_ASSIGNED, payload);
  emitToRoom(`provider:${provider.id}`, SOCKET_EVENTS.BOOKING_ASSIGNED, sanitizedBooking);

  emitToRoom(`booking:${result.booking.id}`, SOCKET_EVENTS.BOOKING_UPDATED, {
    bookingId: result.booking.id,
    bookingStatus: BookingStatus.ACCEPTED,
  });
  emitToRoom(`user:${result.booking.customerId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
    bookingId: result.booking.id,
    bookingStatus: BookingStatus.ACCEPTED,
  });

  for (const expiredOffer of result.otherPendingOffers) {
    emitToRoom(`provider:${expiredOffer.providerId}`, SOCKET_EVENTS.OFFER_CLAIMED, {
      offerId: expiredOffer.id,
      bookingId: result.booking.id,
    });
  }

  return result.booking;
}

export async function rejectOffer(userId: string, offerId: string) {
  const provider = await prisma.provider.findUnique({ where: { userId } });
  if (!provider) {
    throw new AppError(404, 'PROVIDER_NOT_FOUND', 'Provider profile not found');
  }

  const offer = await prisma.bookingOffer.findUnique({ where: { id: offerId } });
  if (!offer || offer.providerId !== provider.id) {
    throw new AppError(404, 'OFFER_NOT_FOUND', 'Offer not found');
  }

  if (offer.status !== OfferStatus.PENDING) {
    throw new AppError(409, 'OFFER_ALREADY_RESPONDED', 'Offer has already been responded to');
  }

  const updated = await prisma.bookingOffer.update({
    where: { id: offerId },
    data: {
      status: OfferStatus.REJECTED,
      respondedAt: new Date(),
    },
  });

  const remainingPending = await prisma.bookingOffer.count({
    where: {
      bookingId: offer.bookingId,
      batchNumber: offer.batchNumber,
      status: OfferStatus.PENDING,
      expiresAt: { gt: new Date() },
    },
  });

  if (remainingPending === 0) {
    await dispatchOfferBatch(offer.bookingId, offer.batchNumber + 1);
  }

  return updated;
}
