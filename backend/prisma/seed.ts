import {
  PricingType,
  PrismaClient,
  UserRole,
  UserStatus,
  VerificationStatus,
} from '@prisma/client';

const prisma = new PrismaClient();

interface SeedCategoryInput {
  name: string;
  slug: string;
  icon: string;
  commissionPercent: number;
  sortOrder: number;
  services: Array<{
    name: string;
    description: string;
    pricingType: PricingType;
    basePricePaise: number;
    inspectionFeePaise: number;
    estimatedMinutes: number;
  }>;
}

const CATEGORIES: SeedCategoryInput[] = [
  {
    name: 'Electrician',
    slug: 'electrician',
    icon: 'zap',
    commissionPercent: 15,
    sortOrder: 1,
    services: [
      {
        name: 'Ceiling Fan & Switchboard Repair',
        description: 'Repair or replacement of ceiling fan regulator, capacitor, or modular switches.',
        pricingType: PricingType.FIXED,
        basePricePaise: 19900,
        inspectionFeePaise: 9900,
        estimatedMinutes: 45,
      },
      {
        name: 'MCB, Inverter & House Wiring Inspection',
        description: 'On-site electrical fault diagnosis with itemized quotation before repair.',
        pricingType: PricingType.QUOTATION,
        basePricePaise: 0,
        inspectionFeePaise: 9900,
        estimatedMinutes: 60,
      },
      {
        name: 'Inverter & Battery Installation',
        description: 'Standard single-battery home inverter setup and testing.',
        pricingType: PricingType.FIXED,
        basePricePaise: 49900,
        inspectionFeePaise: 9900,
        estimatedMinutes: 90,
      },
    ],
  },
  {
    name: 'Plumber',
    slug: 'plumber',
    icon: 'droplets',
    commissionPercent: 15,
    sortOrder: 2,
    services: [
      {
        name: 'Tap, Angle Valve & Mixer Repair',
        description: 'Fix dripping taps or replace standard bathroom/kitchen fittings.',
        pricingType: PricingType.FIXED,
        basePricePaise: 24900,
        inspectionFeePaise: 9900,
        estimatedMinutes: 45,
      },
      {
        name: 'Concealed Pipe Leakage Inspection',
        description: 'Detailed inspection and quote for wall/bathroom pipeline seepage.',
        pricingType: PricingType.QUOTATION,
        basePricePaise: 0,
        inspectionFeePaise: 9900,
        estimatedMinutes: 60,
      },
      {
        name: 'Overhead Water Tank Cleaning (1000L)',
        description: 'Mechanized dewatering, sludge removal, and anti-bacterial wash.',
        pricingType: PricingType.FIXED,
        basePricePaise: 59900,
        inspectionFeePaise: 9900,
        estimatedMinutes: 90,
      },
    ],
  },
  {
    name: 'AC Technician',
    slug: 'ac-technician',
    icon: 'snowflake',
    commissionPercent: 18,
    sortOrder: 3,
    services: [
      {
        name: 'Split AC Foam-Jet Servicing',
        description: 'Deep indoor/outdoor unit jet wash, filter cleaning, and drain flush.',
        pricingType: PricingType.FIXED,
        basePricePaise: 59900,
        inspectionFeePaise: 14900,
        estimatedMinutes: 60,
      },
      {
        name: 'AC Gas Refill & Cooling Diagnosis',
        description: 'Pressure test for leaks and quotation for refrigerant refill/parts.',
        pricingType: PricingType.QUOTATION,
        basePricePaise: 0,
        inspectionFeePaise: 14900,
        estimatedMinutes: 75,
      },
      {
        name: 'Split AC Standard Installation',
        description: 'Wall mounting indoor/outdoor unit with standard piping connection.',
        pricingType: PricingType.FIXED,
        basePricePaise: 129900,
        inspectionFeePaise: 14900,
        estimatedMinutes: 120,
      },
    ],
  },
  {
    name: 'Carpenter',
    slug: 'carpenter',
    icon: 'hammer',
    commissionPercent: 15,
    sortOrder: 4,
    services: [
      {
        name: 'Door Lock, Latch & Hinge Repair',
        description: 'Alignment and hardware fitting for wooden or flush doors.',
        pricingType: PricingType.FIXED,
        basePricePaise: 24900,
        inspectionFeePaise: 9900,
        estimatedMinutes: 45,
      },
      {
        name: 'Wardrobe & Modular Furniture Repair',
        description: 'Inspection and custom quotation for slider channels, hinges, or plywood work.',
        pricingType: PricingType.QUOTATION,
        basePricePaise: 0,
        inspectionFeePaise: 9900,
        estimatedMinutes: 90,
      },
    ],
  },
  {
    name: 'Appliance Repair',
    slug: 'appliance-repair',
    icon: 'tv',
    commissionPercent: 18,
    sortOrder: 5,
    services: [
      {
        name: 'RO Water Purifier Routine Service',
        description: 'Sediment/carbon filter checkup and TDS calibration.',
        pricingType: PricingType.FIXED,
        basePricePaise: 44900,
        inspectionFeePaise: 14900,
        estimatedMinutes: 60,
      },
      {
        name: 'Washing Machine Fault Inspection',
        description: 'Diagnosis of spin, drain, or PCB issues with upfront spare-parts quote.',
        pricingType: PricingType.QUOTATION,
        basePricePaise: 0,
        inspectionFeePaise: 14900,
        estimatedMinutes: 60,
      },
      {
        name: 'Refrigerator Cooling Checkup',
        description: 'Compressor, thermostat, and relay diagnosis with itemized repair quote.',
        pricingType: PricingType.QUOTATION,
        basePricePaise: 0,
        inspectionFeePaise: 14900,
        estimatedMinutes: 60,
      },
    ],
  },
  {
    name: 'Cleaning',
    slug: 'cleaning',
    icon: 'sparkles',
    commissionPercent: 15,
    sortOrder: 6,
    services: [
      {
        name: 'Bathroom Deep Cleaning',
        description: 'Tile descaling, fixture sanitization, and exhaust/mirror cleaning.',
        pricingType: PricingType.FIXED,
        basePricePaise: 49900,
        inspectionFeePaise: 9900,
        estimatedMinutes: 75,
      },
      {
        name: '1 BHK Full Home Deep Cleaning',
        description: 'Floor scrubbing, kitchen degreasing, dusting, and bathroom sanitization.',
        pricingType: PricingType.FIXED,
        basePricePaise: 199900,
        inspectionFeePaise: 9900,
        estimatedMinutes: 240,
      },
      {
        name: 'Sofa & Carpet Shampooing',
        description: 'On-site fabric assessment and quotation based on seater count.',
        pricingType: PricingType.QUOTATION,
        basePricePaise: 0,
        inspectionFeePaise: 9900,
        estimatedMinutes: 90,
      },
    ],
  },
];

async function main() {
  console.log('Seeding Bilaspur hyperlocal home services data...');

  const bilaspurZone = await prisma.serviceZone.upsert({
    where: { city: 'Bilaspur' },
    create: {
      name: 'Bilaspur Pilot Zone',
      city: 'Bilaspur',
      state: 'Chhattisgarh',
      isActive: true,
      centerLat: 22.0797,
      centerLng: 82.1409,
      defaultRadiusKm: 12,
    },
    update: {
      name: 'Bilaspur Pilot Zone',
      state: 'Chhattisgarh',
      isActive: true,
      centerLat: 22.0797,
      centerLng: 82.1409,
      defaultRadiusKm: 12,
    },
  });

  const categoryMap = new Map<string, string>();

  for (const catInput of CATEGORIES) {
    const category = await prisma.category.upsert({
      where: { slug: catInput.slug },
      create: {
        name: catInput.name,
        slug: catInput.slug,
        icon: catInput.icon,
        commissionPercent: catInput.commissionPercent,
        isActive: true,
        sortOrder: catInput.sortOrder,
      },
      update: {
        name: catInput.name,
        icon: catInput.icon,
        commissionPercent: catInput.commissionPercent,
        isActive: true,
        sortOrder: catInput.sortOrder,
      },
    });

    categoryMap.set(catInput.slug, category.id);

    for (const svcInput of catInput.services) {
      const existingSvc = await prisma.service.findFirst({
        where: {
          categoryId: category.id,
          name: svcInput.name,
        },
      });

      if (!existingSvc) {
        await prisma.service.create({
          data: {
            categoryId: category.id,
            name: svcInput.name,
            description: svcInput.description,
            pricingType: svcInput.pricingType,
            basePricePaise: svcInput.basePricePaise,
            inspectionFeePaise: svcInput.inspectionFeePaise,
            estimatedMinutes: svcInput.estimatedMinutes,
            isActive: true,
          },
        });
      }
    }
  }

  // 1 Admin
  await prisma.user.upsert({
    where: { phone: '+919999900000' },
    create: {
      name: 'CHS Bilaspur Admin',
      phone: '+919999900000',
      email: 'admin@chs-bilaspur.in',
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE,
    },
    update: {
      name: 'CHS Bilaspur Admin',
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE,
    },
  });

  // Provider 1: Rajesh Sharma (Electrician + Appliance Repair)
  const providerUser1 = await prisma.user.upsert({
    where: { phone: '+919876543210' },
    create: {
      name: 'Rajesh Sharma',
      phone: '+919876543210',
      email: 'rajesh.electrician@chs-bilaspur.in',
      role: UserRole.PROVIDER,
      status: UserStatus.ACTIVE,
    },
    update: {
      name: 'Rajesh Sharma',
      role: UserRole.PROVIDER,
      status: UserStatus.ACTIVE,
    },
  });

  const provider1 = await prisma.provider.upsert({
    where: { userId: providerUser1.id },
    create: {
      userId: providerUser1.id,
      activeCityId: bilaspurZone.id,
      skills: ['Wiring', 'Inverter Setup', 'RO Service', 'Washing Machine'],
      experienceYears: 6,
      verificationStatus: VerificationStatus.VERIFIED,
      maxRadiusKm: 12,
      latitude: 22.0825,
      longitude: 82.138,
      locationUpdatedAt: new Date(),
      isOnline: true,
      rating: 4.8,
      totalRatings: 28,
      completedJobs: 34,
      ledgerBalancePaise: 0,
    },
    update: {
      activeCityId: bilaspurZone.id,
      verificationStatus: VerificationStatus.VERIFIED,
      isOnline: true,
      latitude: 22.0825,
      longitude: 82.138,
      locationUpdatedAt: new Date(),
    },
  });

  for (const slug of ['electrician', 'appliance-repair']) {
    const categoryId = categoryMap.get(slug);
    if (categoryId) {
      await prisma.providerCategory.upsert({
        where: { providerId_categoryId: { providerId: provider1.id, categoryId } },
        create: { providerId: provider1.id, categoryId },
        update: {},
      });
    }
  }

  // Provider 2: Amit Verma (Plumber + AC Technician + Cleaning)
  const providerUser2 = await prisma.user.upsert({
    where: { phone: '+919876543211' },
    create: {
      name: 'Amit Verma',
      phone: '+919876543211',
      email: 'amit.services@chs-bilaspur.in',
      role: UserRole.PROVIDER,
      status: UserStatus.ACTIVE,
    },
    update: {
      name: 'Amit Verma',
      role: UserRole.PROVIDER,
      status: UserStatus.ACTIVE,
    },
  });

  const provider2 = await prisma.provider.upsert({
    where: { userId: providerUser2.id },
    create: {
      userId: providerUser2.id,
      activeCityId: bilaspurZone.id,
      skills: ['Split AC Jet Wash', 'Pipe Fitting', 'Deep Cleaning'],
      experienceYears: 5,
      verificationStatus: VerificationStatus.VERIFIED,
      maxRadiusKm: 12,
      latitude: 22.0752,
      longitude: 82.1475,
      locationUpdatedAt: new Date(),
      isOnline: true,
      rating: 4.7,
      totalRatings: 19,
      completedJobs: 21,
      ledgerBalancePaise: 0,
    },
    update: {
      activeCityId: bilaspurZone.id,
      verificationStatus: VerificationStatus.VERIFIED,
      isOnline: true,
      latitude: 22.0752,
      longitude: 82.1475,
      locationUpdatedAt: new Date(),
    },
  });

  for (const slug of ['plumber', 'ac-technician', 'cleaning']) {
    const categoryId = categoryMap.get(slug);
    if (categoryId) {
      await prisma.providerCategory.upsert({
        where: { providerId_categoryId: { providerId: provider2.id, categoryId } },
        create: { providerId: provider2.id, categoryId },
        update: {},
      });
    }
  }

  // 1 Test Customer
  const customer = await prisma.user.upsert({
    where: { phone: '+919111122222' },
    create: {
      name: 'Priya Tiwari',
      phone: '+919111122222',
      email: 'priya.customer@chs-bilaspur.in',
      role: UserRole.CUSTOMER,
      status: UserStatus.ACTIVE,
    },
    update: {
      name: 'Priya Tiwari',
      role: UserRole.CUSTOMER,
      status: UserStatus.ACTIVE,
    },
  });

  const existingAddress = await prisma.address.findFirst({
    where: { userId: customer.id },
  });

  if (!existingAddress) {
    await prisma.address.create({
      data: {
        userId: customer.id,
        label: 'Home',
        fullText: 'House 24, Sector B, Civil Lines, Bilaspur, Chhattisgarh 495001',
        landmark: 'Near Link Road Chowk',
        latitude: 22.0805,
        longitude: 82.1415,
        isDefault: true,
      },
    });
  }

  console.log('Seed completed successfully:', {
    zone: bilaspurZone.city,
    categories: categoryMap.size,
    adminPhone: '+919999900000',
    providerPhones: ['+919876543210', '+919876543211'],
    customerPhone: '+919111122222',
  });
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
