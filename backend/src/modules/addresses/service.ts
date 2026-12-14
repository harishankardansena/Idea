import { prisma } from '../../config/database';
import { AppError } from '../../middleware/errorHandler';

export async function createAddress(
  userId: string,
  data: {
    label?: string;
    fullText: string;
    landmark?: string | null;
    latitude: number;
    longitude: number;
    isDefault?: boolean;
  },
) {
  return prisma.$transaction(async (tx) => {
    if (data.isDefault) {
      await tx.address.updateMany({
        where: { userId, isDefault: true },
        data: { isDefault: false },
      });
    }

    return tx.address.create({
      data: {
        userId,
        label: data.label ?? 'Home',
        fullText: data.fullText,
        landmark: data.landmark ?? null,
        latitude: data.latitude,
        longitude: data.longitude,
        isDefault: data.isDefault ?? false,
      },
    });
  });
}

export async function listUserAddresses(userId: string) {
  return prisma.address.findMany({
    where: { userId },
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
  });
}

export async function updateAddress(
  userId: string,
  addressId: string,
  data: {
    label?: string;
    fullText?: string;
    landmark?: string | null;
    latitude?: number;
    longitude?: number;
    isDefault?: boolean;
  },
) {
  const existing = await prisma.address.findFirst({
    where: { id: addressId, userId },
  });
  if (!existing) {
    throw new AppError(404, 'ADDRESS_NOT_FOUND', 'Address not found');
  }

  return prisma.$transaction(async (tx) => {
    if (data.isDefault) {
      await tx.address.updateMany({
        where: { userId, isDefault: true, id: { not: addressId } },
        data: { isDefault: false },
      });
    }

    return tx.address.update({
      where: { id: addressId },
      data,
    });
  });
}

export async function deleteAddress(userId: string, addressId: string) {
  const existing = await prisma.address.findFirst({
    where: { id: addressId, userId },
  });
  if (!existing) {
    throw new AppError(404, 'ADDRESS_NOT_FOUND', 'Address not found');
  }

  await prisma.address.delete({ where: { id: addressId } });
  return { deleted: true, id: addressId };
}
