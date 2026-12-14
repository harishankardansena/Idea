import { Prisma } from '@prisma/client';
import { prisma } from '../../config/database';
import { AppError } from '../../middleware/errorHandler';

export async function listActiveZones() {
  return prisma.serviceZone.findMany({
    where: { isActive: true },
    orderBy: { name: 'asc' },
  });
}

export async function listAllZones() {
  return prisma.serviceZone.findMany({
    orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
  });
}

export async function createZone(data: {
  name: string;
  city: string;
  state?: string;
  isActive?: boolean;
  centerLat: number;
  centerLng: number;
  defaultRadiusKm?: number;
  polygonGeoJson?: unknown;
}) {
  return prisma.serviceZone.create({
    data: {
      name: data.name,
      city: data.city,
      state: data.state ?? 'Chhattisgarh',
      isActive: data.isActive ?? false,
      centerLat: data.centerLat,
      centerLng: data.centerLng,
      defaultRadiusKm: data.defaultRadiusKm ?? 12,
      polygonGeoJson:
        data.polygonGeoJson !== undefined
          ? (data.polygonGeoJson as Prisma.InputJsonValue)
          : undefined,
    },
  });
}

export async function updateZone(
  id: string,
  data: {
    name?: string;
    city?: string;
    state?: string;
    isActive?: boolean;
    centerLat?: number;
    centerLng?: number;
    defaultRadiusKm?: number;
    polygonGeoJson?: unknown;
  },
) {
  const existing = await prisma.serviceZone.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError(404, 'ZONE_NOT_FOUND', 'Service zone not found');
  }

  return prisma.serviceZone.update({
    where: { id },
    data: {
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.city !== undefined ? { city: data.city } : {}),
      ...(data.state !== undefined ? { state: data.state } : {}),
      ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      ...(data.centerLat !== undefined ? { centerLat: data.centerLat } : {}),
      ...(data.centerLng !== undefined ? { centerLng: data.centerLng } : {}),
      ...(data.defaultRadiusKm !== undefined ? { defaultRadiusKm: data.defaultRadiusKm } : {}),
      ...(data.polygonGeoJson !== undefined
        ? { polygonGeoJson: data.polygonGeoJson as Prisma.InputJsonValue }
        : {}),
    },
  });
}

export async function deleteZone(id: string) {
  const existing = await prisma.serviceZone.findUnique({
    where: { id },
    include: {
      _count: {
        select: { providers: true, bookings: true },
      },
    },
  });

  if (!existing) {
    throw new AppError(404, 'ZONE_NOT_FOUND', 'Service zone not found');
  }

  if (existing._count.providers > 0 || existing._count.bookings > 0) {
    return prisma.serviceZone.update({
      where: { id },
      data: { isActive: false },
    });
  }

  return prisma.serviceZone.delete({ where: { id } });
}
