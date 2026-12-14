import { PricingType } from '@chs/shared';
import { prisma } from '../../config/database';
import { AppError } from '../../middleware/errorHandler';

export async function listActiveCategories() {
  return prisma.category.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  });
}

export async function listAllCategories() {
  return prisma.category.findMany({
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    include: {
      _count: {
        select: { services: true, providerCategories: true },
      },
    },
  });
}

export async function createCategory(data: {
  name: string;
  slug: string;
  icon?: string | null;
  commissionPercent?: number;
  isActive?: boolean;
  sortOrder?: number;
}) {
  return prisma.category.create({ data });
}

export async function updateCategory(
  id: string,
  data: {
    name?: string;
    slug?: string;
    icon?: string | null;
    commissionPercent?: number;
    isActive?: boolean;
    sortOrder?: number;
  },
) {
  const existing = await prisma.category.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
  }

  return prisma.category.update({ where: { id }, data });
}

export async function deleteCategory(id: string) {
  const existing = await prisma.category.findUnique({
    where: { id },
    include: { _count: { select: { bookings: true, services: true } } },
  });
  if (!existing) {
    throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
  }

  if (existing._count.bookings > 0 || existing._count.services > 0) {
    return prisma.category.update({
      where: { id },
      data: { isActive: false },
    });
  }

  return prisma.category.delete({ where: { id } });
}

export async function listActiveServices(filters: {
  categoryId?: string;
  pricingType?: PricingType;
}) {
  return prisma.service.findMany({
    where: {
      isActive: true,
      category: { isActive: true },
      ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
      ...(filters.pricingType ? { pricingType: filters.pricingType } : {}),
    },
    include: {
      category: {
        select: { id: true, name: true, slug: true, commissionPercent: true },
      },
    },
    orderBy: { name: 'asc' },
  });
}

export async function listAllServices(filters: {
  categoryId?: string;
  pricingType?: PricingType;
}) {
  return prisma.service.findMany({
    where: {
      ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
      ...(filters.pricingType ? { pricingType: filters.pricingType } : {}),
    },
    include: {
      category: {
        select: { id: true, name: true, slug: true },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function createService(data: {
  categoryId: string;
  name: string;
  description?: string | null;
  pricingType?: PricingType;
  basePricePaise?: number;
  inspectionFeePaise?: number;
  estimatedMinutes?: number;
  isActive?: boolean;
}) {
  const category = await prisma.category.findUnique({ where: { id: data.categoryId } });
  if (!category) {
    throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
  }

  return prisma.service.create({ data });
}

export async function updateService(
  id: string,
  data: {
    categoryId?: string;
    name?: string;
    description?: string | null;
    pricingType?: PricingType;
    basePricePaise?: number;
    inspectionFeePaise?: number;
    estimatedMinutes?: number;
    isActive?: boolean;
  },
) {
  const existing = await prisma.service.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError(404, 'SERVICE_NOT_FOUND', 'Service not found');
  }

  if (data.categoryId) {
    const category = await prisma.category.findUnique({ where: { id: data.categoryId } });
    if (!category) {
      throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
    }
  }

  return prisma.service.update({ where: { id }, data });
}

export async function deleteService(id: string) {
  const existing = await prisma.service.findUnique({
    where: { id },
    include: { _count: { select: { bookings: true } } },
  });
  if (!existing) {
    throw new AppError(404, 'SERVICE_NOT_FOUND', 'Service not found');
  }

  if (existing._count.bookings > 0) {
    return prisma.service.update({
      where: { id },
      data: { isActive: false },
    });
  }

  return prisma.service.delete({ where: { id } });
}
