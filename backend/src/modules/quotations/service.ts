import {
  BookingStatus,
  BookingType,
  QuotationStatus,
  SOCKET_EVENTS,
  UserRole,
  VerificationStatus,
} from '@chs/shared';
import { prisma } from '../../config/database';
import { AppError } from '../../middleware/errorHandler';
import { assertValidBookingTransition } from '../../utils/bookingUtils';
import { emitToRoom } from '../../utils/socketEmitter';

export async function submitQuotation(
  bookingId: string,
  userId: string,
  data: {
    labourPaise: number;
    materialPaise: number;
    estimatedMinutes: number;
    exclusions?: string;
    validForMinutes: number;
  },
) {
  const provider = await prisma.provider.findUnique({
    where: { userId },
    include: { categories: true, user: { select: { id: true, name: true } } },
  });

  if (!provider) {
    throw new AppError(404, 'PROVIDER_NOT_FOUND', 'Provider profile not found');
  }

  if (provider.verificationStatus !== VerificationStatus.VERIFIED) {
    throw new AppError(403, 'PROVIDER_NOT_VERIFIED', 'Only verified providers can submit quotes');
  }

  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!booking) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  }

  if (
    booking.bookingStatus !== BookingStatus.QUOTATION_OPEN &&
    booking.bookingStatus !== BookingStatus.QUOTES_RECEIVED
  ) {
    throw new AppError(
      400,
      'QUOTATIONS_CLOSED',
      'This booking is no longer accepting quotations',
    );
  }

  if (provider.activeCityId !== booking.cityId) {
    throw new AppError(403, 'CITY_MISMATCH', 'Provider does not operate in this booking city');
  }

  if (!provider.categories.some((c) => c.categoryId === booking.categoryId)) {
    throw new AppError(403, 'CATEGORY_MISMATCH', 'Provider is not registered for this category');
  }

  const existingQuote = await prisma.quotation.findFirst({
    where: {
      bookingId,
      providerId: provider.id,
      status: QuotationStatus.PENDING,
    },
  });

  if (existingQuote) {
    throw new AppError(409, 'QUOTATION_EXISTS', 'You already have a pending quote on this booking');
  }

  const totalPaise = data.labourPaise + data.materialPaise;
  const expiresAt = new Date(Date.now() + data.validForMinutes * 60 * 1000);

  const quotation = await prisma.$transaction(async (tx) => {
    const created = await tx.quotation.create({
      data: {
        bookingId,
        providerId: provider.id,
        labourPaise: data.labourPaise,
        materialPaise: data.materialPaise,
        totalPaise,
        estimatedMinutes: data.estimatedMinutes,
        exclusions: data.exclusions ?? null,
        status: QuotationStatus.PENDING,
        expiresAt,
      },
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
    });

    if (booking.bookingStatus === BookingStatus.QUOTATION_OPEN) {
      assertValidBookingTransition(BookingStatus.QUOTATION_OPEN, BookingStatus.QUOTES_RECEIVED);
      await tx.booking.update({
        where: { id: bookingId },
        data: { bookingStatus: BookingStatus.QUOTES_RECEIVED },
      });
      await tx.bookingEvent.create({
        data: {
          bookingId,
          fromStatus: BookingStatus.QUOTATION_OPEN,
          toStatus: BookingStatus.QUOTES_RECEIVED,
          actorId: userId,
          actorRole: UserRole.PROVIDER,
          metadata: { quotationId: created.id, totalPaise },
        },
      });
    }

    return created;
  });

  emitToRoom(`booking:${bookingId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
    bookingId,
    bookingStatus: BookingStatus.QUOTES_RECEIVED,
    newQuotationId: quotation.id,
  });
  emitToRoom(`user:${booking.customerId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
    bookingId,
    bookingStatus: BookingStatus.QUOTES_RECEIVED,
    newQuotationId: quotation.id,
  });

  return quotation;
}

export async function listBookingQuotations(
  bookingId: string,
  actor: { id: string; role: UserRole; providerId?: string },
) {
  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!booking) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  }

  if (actor.role === UserRole.CUSTOMER && booking.customerId !== actor.id) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have access to this booking');
  }

  const where: Record<string, unknown> = { bookingId };
  if (actor.role === UserRole.PROVIDER) {
    if (!actor.providerId) {
      return [];
    }
    where.providerId = actor.providerId;
  }

  return prisma.quotation.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: {
      provider: {
        select: {
          id: true,
          rating: true,
          completedJobs: true,
          user: { select: { id: true, name: true, profileImageKey: true } },
        },
      },
    },
  });
}

export async function acceptQuotation(quotationId: string, customerId: string) {
  const initialQuote = await prisma.quotation.findUnique({
    where: { id: quotationId },
    include: { booking: true },
  });

  if (!initialQuote) {
    throw new AppError(404, 'QUOTATION_NOT_FOUND', 'Quotation not found');
  }

  if (initialQuote.booking.customerId !== customerId) {
    throw new AppError(403, 'FORBIDDEN', 'Only the booking customer can accept a quotation');
  }

  const result = await prisma.$transaction(async (tx) => {
    const lockedRows = await tx.$queryRaw<
      Array<{
        id: string;
        customerId: string;
        providerId: string | null;
        bookingStatus: string;
        bookingType: string;
      }>
    >`SELECT id, "customerId", "providerId", "bookingStatus", "bookingType"
      FROM bookings
      WHERE id = ${initialQuote.bookingId}
      FOR UPDATE`;

    const lockedBooking = lockedRows[0];
    if (!lockedBooking) {
      throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    }

    const quote = await tx.quotation.findUnique({ where: { id: quotationId } });
    if (!quote || quote.status !== QuotationStatus.PENDING) {
      throw new AppError(409, 'QUOTATION_NOT_PENDING', 'Quotation is no longer pending');
    }

    if (quote.expiresAt < new Date()) {
      await tx.quotation.update({
        where: { id: quotationId },
        data: { status: QuotationStatus.EXPIRED },
      });
      throw new AppError(410, 'QUOTATION_EXPIRED', 'This quotation has expired');
    }

    const currentStatus = lockedBooking.bookingStatus as BookingStatus;
    assertValidBookingTransition(currentStatus, BookingStatus.QUOTE_ACCEPTED);

    const finalAssignmentStatus =
      lockedBooking.bookingType === BookingType.SCHEDULED
        ? BookingStatus.SCHEDULED
        : BookingStatus.ACCEPTED;

    assertValidBookingTransition(BookingStatus.QUOTE_ACCEPTED, finalAssignmentStatus);

    await tx.quotation.update({
      where: { id: quotationId },
      data: { status: QuotationStatus.ACCEPTED },
    });

    await tx.quotation.updateMany({
      where: {
        bookingId: lockedBooking.id,
        id: { not: quotationId },
        status: QuotationStatus.PENDING,
      },
      data: { status: QuotationStatus.EXPIRED },
    });

    const updatedBooking = await tx.booking.update({
      where: { id: lockedBooking.id },
      data: {
        providerId: quote.providerId,
        quotedAmountPaise: quote.totalPaise,
        estimatedMinutes: quote.estimatedMinutes,
        bookingStatus: finalAssignmentStatus,
      },
      include: {
        service: true,
        category: true,
        provider: {
          include: {
            user: { select: { id: true, name: true, phone: true } },
          },
        },
      },
    });

    if (lockedBooking.bookingType === BookingType.INSTANT) {
      await tx.provider.update({
        where: { id: quote.providerId },
        data: { currentBookingId: lockedBooking.id },
      });
    }

    await tx.bookingEvent.createMany({
      data: [
        {
          bookingId: lockedBooking.id,
          fromStatus: currentStatus,
          toStatus: BookingStatus.QUOTE_ACCEPTED,
          actorId: customerId,
          actorRole: UserRole.CUSTOMER,
          metadata: { quotationId: quote.id, totalPaise: quote.totalPaise },
        },
        {
          bookingId: lockedBooking.id,
          fromStatus: BookingStatus.QUOTE_ACCEPTED,
          toStatus: finalAssignmentStatus,
          actorId: customerId,
          actorRole: UserRole.CUSTOMER,
          metadata: { providerId: quote.providerId },
        },
      ],
    });

    return updatedBooking;
  });

  emitToRoom(`booking:${result.id}`, SOCKET_EVENTS.BOOKING_ASSIGNED, {
    bookingId: result.id,
    bookingStatus: result.bookingStatus,
    providerId: result.providerId,
  });
  emitToRoom(`provider:${result.providerId}`, SOCKET_EVENTS.BOOKING_ASSIGNED, {
    bookingId: result.id,
    bookingStatus: result.bookingStatus,
    providerId: result.providerId,
  });
  emitToRoom(`booking:${result.id}`, SOCKET_EVENTS.BOOKING_UPDATED, {
    bookingId: result.id,
    bookingStatus: result.bookingStatus,
  });

  return result;
}

export async function rejectQuotation(quotationId: string, customerId: string) {
  const quote = await prisma.quotation.findUnique({
    where: { id: quotationId },
    include: { booking: true },
  });

  if (!quote) {
    throw new AppError(404, 'QUOTATION_NOT_FOUND', 'Quotation not found');
  }

  if (quote.booking.customerId !== customerId) {
    throw new AppError(403, 'FORBIDDEN', 'Only the booking customer can reject a quotation');
  }

  if (quote.status !== QuotationStatus.PENDING) {
    throw new AppError(409, 'QUOTATION_NOT_PENDING', 'Quotation is no longer pending');
  }

  return prisma.quotation.update({
    where: { id: quotationId },
    data: { status: QuotationStatus.REJECTED },
  });
}
