import crypto from 'node:crypto';
import {
  BookingStatus,
  OfferStatus,
  SOCKET_EVENTS,
  UserRole,
  VerificationStatus,
} from '@chs/shared';
import { prisma } from '../../config/database';
import { createPresignedDownloadUrl, createPresignedUploadUrl } from '../../config/r2';
import { AppError } from '../../middleware/errorHandler';
import { calculateDistanceKm } from '../../utils/geo';
import { emitToRoom } from '../../utils/socketEmitter';

async function getProviderByUserId(userId: string) {
  const provider = await prisma.provider.findUnique({
    where: { userId },
  });
  if (!provider) {
    throw new AppError(404, 'PROVIDER_NOT_FOUND', 'Provider profile not found for this user');
  }
  return provider;
}

export async function registerProvider(
  userId: string,
  data: {
    name?: string;
    activeCityId: string;
    categoryIds: string[];
    skills: string[];
    experienceYears: number;
    maxRadiusKm: number;
    latitude?: number;
    longitude?: number;
    payoutAccountReference?: string;
  },
) {
  const existing = await prisma.provider.findUnique({ where: { userId } });
  if (existing) {
    throw new AppError(409, 'PROVIDER_ALREADY_EXISTS', 'Provider profile already registered');
  }

  const city = await prisma.serviceZone.findUnique({ where: { id: data.activeCityId } });
  if (!city) {
    throw new AppError(404, 'ZONE_NOT_FOUND', 'Selected service city/zone does not exist');
  }

  const uniqueCategoryIds = [...new Set(data.categoryIds)];
  const categories = await prisma.category.findMany({
    where: { id: { in: uniqueCategoryIds }, isActive: true },
  });
  if (categories.length !== uniqueCategoryIds.length) {
    throw new AppError(400, 'INVALID_CATEGORIES', 'One or more selected categories are invalid');
  }

  return prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: {
        role: UserRole.PROVIDER,
        ...(data.name ? { name: data.name } : {}),
      },
    });

    const provider = await tx.provider.create({
      data: {
        userId,
        activeCityId: data.activeCityId,
        skills: data.skills,
        experienceYears: data.experienceYears,
        maxRadiusKm: data.maxRadiusKm,
        latitude: data.latitude ?? city.centerLat,
        longitude: data.longitude ?? city.centerLng,
        locationUpdatedAt: new Date(),
        payoutAccountReference: data.payoutAccountReference ?? null,
        verificationStatus: VerificationStatus.PENDING,
        isOnline: false,
        categories: {
          create: uniqueCategoryIds.map((categoryId) => ({ categoryId })),
        },
      },
      include: {
        user: { select: { id: true, name: true, phone: true, email: true, role: true } },
        activeCity: true,
        categories: { include: { category: true } },
      },
    });

    return provider;
  });
}

export async function createProviderDocumentUpload(
  userId: string,
  data: {
    docType: string;
    fileName?: string;
    contentType: string;
    notes?: string;
  },
) {
  const provider = await getProviderByUserId(userId);
  const safeExt = data.fileName?.includes('.')
    ? data.fileName.slice(data.fileName.lastIndexOf('.')).replace(/[^a-zA-Z0-9.]/g, '')
    : '';
  const objectKey = `providers/${provider.id}/documents/${data.docType.toLowerCase()}-${crypto.randomUUID()}${safeExt}`;

  const [uploadInfo, downloadInfo, document] = await Promise.all([
    createPresignedUploadUrl({
      objectKey,
      contentType: data.contentType,
    }),
    createPresignedDownloadUrl({ objectKey }),
    prisma.providerDocument.create({
      data: {
        providerId: provider.id,
        docType: data.docType,
        r2ObjectKey: objectKey,
        status: VerificationStatus.PENDING,
        notes: data.notes ?? null,
      },
    }),
  ]);

  return {
    document,
    r2ObjectKey: objectKey,
    uploadUrl: uploadInfo.uploadUrl,
    downloadUrl: downloadInfo.downloadUrl,
    isMockStorage: uploadInfo.isMock,
  };
}

export async function getProviderProfile(userId: string) {
  const provider = await prisma.provider.findUnique({
    where: { userId },
    include: {
      user: {
        select: { id: true, name: true, phone: true, email: true, role: true, profileImageKey: true },
      },
      activeCity: true,
      categories: { include: { category: true } },
      documents: { orderBy: { createdAt: 'desc' } },
      availability: { orderBy: { dayOfWeek: 'asc' } },
    },
  });

  if (!provider) {
    throw new AppError(404, 'PROVIDER_NOT_FOUND', 'Provider profile not found');
  }

  return provider;
}

export async function updateProviderAvailability(
  userId: string,
  data: {
    isOnline?: boolean;
    maxRadiusKm?: number;
    pushToken?: string;
    schedule?: Array<{
      dayOfWeek: number;
      startTime: string;
      endTime: string;
      isActive: boolean;
    }>;
  },
) {
  const provider = await getProviderByUserId(userId);

  if (data.isOnline === true && provider.verificationStatus !== VerificationStatus.VERIFIED) {
    throw new AppError(
      403,
      'PROVIDER_NOT_VERIFIED',
      'Your profile must be verified by an admin before going online',
    );
  }

  return prisma.$transaction(async (tx) => {
    const pushTokens = data.pushToken
      ? [...new Set([...provider.pushTokens, data.pushToken])]
      : undefined;

    await tx.provider.update({
      where: { id: provider.id },
      data: {
        ...(data.isOnline !== undefined ? { isOnline: data.isOnline } : {}),
        ...(data.maxRadiusKm !== undefined ? { maxRadiusKm: data.maxRadiusKm } : {}),
        ...(pushTokens ? { pushTokens } : {}),
      },
    });

    if (data.schedule && data.schedule.length > 0) {
      for (const slot of data.schedule) {
        await tx.providerAvailability.upsert({
          where: {
            providerId_dayOfWeek: {
              providerId: provider.id,
              dayOfWeek: slot.dayOfWeek,
            },
          },
          create: {
            providerId: provider.id,
            dayOfWeek: slot.dayOfWeek,
            startTime: slot.startTime,
            endTime: slot.endTime,
            isActive: slot.isActive,
          },
          update: {
            startTime: slot.startTime,
            endTime: slot.endTime,
            isActive: slot.isActive,
          },
        });
      }
    }

    return tx.provider.findUnique({
      where: { id: provider.id },
      include: {
        availability: { orderBy: { dayOfWeek: 'asc' } },
      },
    });
  });
}

export async function updateProviderLocation(
  userId: string,
  data: { latitude: number; longitude: number },
) {
  const provider = await getProviderByUserId(userId);

  const updated = await prisma.provider.update({
    where: { id: provider.id },
    data: {
      latitude: data.latitude,
      longitude: data.longitude,
      locationUpdatedAt: new Date(),
    },
    select: {
      id: true,
      latitude: true,
      longitude: true,
      locationUpdatedAt: true,
      currentBookingId: true,
    },
  });

  if (updated.currentBookingId) {
    emitToRoom(`booking:${updated.currentBookingId}`, SOCKET_EVENTS.PROVIDER_LOCATION_BROADCAST, {
      bookingId: updated.currentBookingId,
      providerId: updated.id,
      latitude: updated.latitude,
      longitude: updated.longitude,
      updatedAt: updated.locationUpdatedAt?.toISOString(),
    });
  }

  return updated;
}

export async function findNearbyProviders(query: {
  lat: number;
  lng: number;
  categoryId?: string;
  cityId?: string;
  radiusKm: number;
}) {
  const providers = await prisma.provider.findMany({
    where: {
      verificationStatus: VerificationStatus.VERIFIED,
      isOnline: true,
      latitude: { not: null },
      longitude: { not: null },
      ...(query.cityId ? { activeCityId: query.cityId } : {}),
      ...(query.categoryId
        ? {
            categories: {
              some: { categoryId: query.categoryId },
            },
          }
        : {}),
    },
    include: {
      user: { select: { id: true, name: true, profileImageKey: true } },
      categories: { include: { category: { select: { id: true, name: true, slug: true } } } },
    },
  });

  return providers
    .map((p) => {
      const distanceKm = calculateDistanceKm(query.lat, query.lng, p.latitude!, p.longitude!);
      return {
        id: p.id,
        userId: p.userId,
        name: p.user.name ?? 'Service Partner',
        verificationStatus: p.verificationStatus,
        isOnline: p.isOnline,
        rating: p.rating,
        totalRatings: p.totalRatings,
        completedJobs: p.completedJobs,
        ledgerBalancePaise: p.ledgerBalancePaise,
        maxRadiusKm: p.maxRadiusKm,
        latitude: p.latitude,
        longitude: p.longitude,
        distanceKm,
        categories: p.categories.map((c) => c.category),
      };
    })
    .filter((p) => p.distanceKm <= query.radiusKm && p.distanceKm <= p.maxRadiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

export async function getProviderRequests(userId: string) {
  const provider = await prisma.provider.findUnique({
    where: { userId },
    include: { categories: true },
  });
  if (!provider) {
    throw new AppError(404, 'PROVIDER_NOT_FOUND', 'Provider profile not found');
  }

  const now = new Date();
  const categoryIds = provider.categories.map((c) => c.categoryId);

  const [rawOffers, activeBookings, scheduledBookings, quotationBookings] = await Promise.all([
    prisma.bookingOffer.findMany({
      where: {
        providerId: provider.id,
        status: OfferStatus.PENDING,
        expiresAt: { gt: now },
      },
      include: {
        booking: {
          include: {
            service: true,
            category: true,
            customer: { select: { id: true, name: true, phone: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.booking.findMany({
      where: {
        providerId: provider.id,
        bookingStatus: {
          in: [
            BookingStatus.ACCEPTED,
            BookingStatus.PROVIDER_EN_ROUTE,
            BookingStatus.ARRIVED,
            BookingStatus.IN_PROGRESS,
            BookingStatus.REVISION_PENDING,
            BookingStatus.COMPLETED,
          ],
        },
      },
      include: {
        service: true,
        category: true,
        customer: { select: { id: true, name: true, phone: true } },
      },
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.booking.findMany({
      where: {
        providerId: provider.id,
        bookingStatus: {
          in: [BookingStatus.SCHEDULED, BookingStatus.QUOTE_ACCEPTED],
        },
      },
      include: {
        service: true,
        category: true,
        customer: { select: { id: true, name: true, phone: true } },
      },
      orderBy: { scheduledAt: 'asc' },
    }),
    categoryIds.length > 0 && provider.verificationStatus === VerificationStatus.VERIFIED
      ? prisma.booking.findMany({
          where: {
            cityId: provider.activeCityId,
            categoryId: { in: categoryIds },
            bookingStatus: { in: [BookingStatus.QUOTATION_OPEN, BookingStatus.QUOTES_RECEIVED] },
            quotations: {
              none: { providerId: provider.id },
            },
          },
          include: {
            service: true,
            category: true,
            customer: { select: { id: true, name: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 25,
        })
      : Promise.resolve([]),
  ]);

  const stripOtp = <T extends { startOtp?: string }>({ startOtp: _otp, ...rest }: T) => rest;

  const offers = rawOffers.map((offer) => ({
    ...offer,
    booking: stripOtp(offer.booking),
    distanceKm:
      provider.latitude !== null && provider.longitude !== null
        ? calculateDistanceKm(
            provider.latitude,
            provider.longitude,
            offer.booking.latitude,
            offer.booking.longitude,
          )
        : undefined,
  }));

  return {
    offers,
    activeBookings: activeBookings.map(stripOtp),
    scheduledBookings: scheduledBookings.map(stripOtp),
    quotationRequests: quotationBookings.map(stripOtp),
  };
}

export async function getProviderEarnings(userId: string) {
  const provider = await getProviderByUserId(userId);

  const ledgers = await prisma.commissionLedger.findMany({
    where: { providerId: provider.id },
    orderBy: { createdAt: 'desc' },
    take: 50,
    include: {
      booking: {
        select: {
          id: true,
          paymentMethod: true,
          finalAmountPaise: true,
          platformCommissionPaise: true,
          completedAt: true,
        },
      },
    },
  });

  const totals = ledgers.reduce(
    (acc, entry) => {
      if (entry.entryType === 'ONLINE_EARNING_CREDIT') {
        acc.onlineCreditsPaise += entry.amountPaise;
      } else if (entry.entryType === 'CASH_COMMISSION_DEBIT') {
        acc.cashCommissionDebitsPaise += Math.abs(entry.amountPaise);
      } else if (entry.entryType === 'PAYOUT_DEBIT') {
        acc.payoutsDebitedPaise += Math.abs(entry.amountPaise);
      }
      return acc;
    },
    {
      onlineCreditsPaise: 0,
      cashCommissionDebitsPaise: 0,
      payoutsDebitedPaise: 0,
    },
  );

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const completedBookings = await prisma.booking.findMany({
    where: {
      providerId: provider.id,
      bookingStatus: {
        in: [BookingStatus.COMPLETED, BookingStatus.PAYMENT_CONFIRMED, BookingStatus.CLOSED],
      },
    },
    select: {
      finalAmountPaise: true,
      quotedAmountPaise: true,
      platformCommissionPaise: true,
      completedAt: true,
    },
  });

  let todayEarningsPaise = 0;
  let totalEarningsPaise = 0;
  let totalCommissionPaise = 0;

  for (const b of completedBookings) {
    const gross = b.finalAmountPaise ?? b.quotedAmountPaise ?? 0;
    const comm = b.platformCommissionPaise ?? 0;
    const net = Math.max(0, gross - comm);
    totalEarningsPaise += net;
    totalCommissionPaise += comm;
    if (b.completedAt && b.completedAt >= startOfToday) {
      todayEarningsPaise += net;
    }
  }

  return {
    ledgerBalancePaise: provider.ledgerBalancePaise,
    completedJobs: provider.completedJobs,
    rating: provider.rating,
    todayEarningsPaise,
    totalEarningsPaise,
    totalCommissionPaise,
    cashDuesPaise: provider.ledgerBalancePaise < 0 ? Math.abs(provider.ledgerBalancePaise) : 0,
    payoutDuePaise: provider.ledgerBalancePaise > 0 ? provider.ledgerBalancePaise : 0,
    summary: totals,
    entries: ledgers,
    ledgerEntries: ledgers,
  };
}

export async function getProviderPayouts(userId: string) {
  const provider = await getProviderByUserId(userId);

  const payouts = await prisma.payout.findMany({
    where: { providerId: provider.id },
    orderBy: { createdAt: 'desc' },
  });

  return {
    ledgerBalancePaise: provider.ledgerBalancePaise,
    payoutAccountReference: provider.payoutAccountReference,
    payouts,
  };
}

export async function getProviderPublicById(providerId: string) {
  const provider = await prisma.provider.findUnique({
    where: { id: providerId },
    include: {
      user: { select: { id: true, name: true, profileImageKey: true } },
      activeCity: { select: { id: true, name: true, city: true, state: true } },
      categories: { include: { category: true } },
      reviewsReceived: {
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
          customer: { select: { id: true, name: true } },
        },
      },
    },
  });

  if (!provider) {
    throw new AppError(404, 'PROVIDER_NOT_FOUND', 'Provider not found');
  }

  return provider;
}
