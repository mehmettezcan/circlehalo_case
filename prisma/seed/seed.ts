import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  EventSourceEnum,
  ImportStatusEnum,
  MarketplaceEnum,
  PrismaClient,
  SyncEventTypeEnum,
  SyncStatusEnum,
} from '@prisma/client';

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL is required for seed script.');
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

const seedOrganizations = [
  {
    id: '5a8034d1-cdcf-4f3f-9f0d-c77d11f2f766',
    name: 'Randevium Labs',
  },
];

const seedStores = [
  {
    id: '1f9e65d0-05d1-42a8-8f80-f71d7e249f41',
    organizationId: '5a8034d1-cdcf-4f3f-9f0d-c77d11f2f766',
    marketplace: MarketplaceEnum.etsy,
    externalStoreId: 'etsy-demo-001',
    storeName: 'Randevium Etsy Store',
    accessToken: 'seed-etsy-token',
    currency: 'USD',
    syncToken: 'b4f3d127-83e2-4d35-9f2f-2edc27bd4781',
    isActive: true,
  },
];

async function main() {
  for (const organization of seedOrganizations) {
    await prisma.organization.upsert({
      where: { id: organization.id },
      create: organization,
      update: {
        name: organization.name,
      },
    });
  }

  await prisma.organizationCallback.upsert({
    where: {
      organizationId: seedOrganizations[0].id,
    },
    create: {
      organizationId: seedOrganizations[0].id,
      callbackUrl: 'http://127.0.0.1:4000/webhook/sync',
      isActive: true,
    },
    update: {
      callbackUrl: 'http://127.0.0.1:4000/webhook/sync',
      isActive: true,
    },
  });

  for (const store of seedStores) {
    await prisma.store.upsert({
      where: { id: store.id },
      create: {
        ...store,
      },
      update: {
        organizationId: store.organizationId,
        marketplace: store.marketplace,
        externalStoreId: store.externalStoreId,
        storeName: store.storeName,
        accessToken: store.accessToken,
        currency: store.currency,
        syncToken: store.syncToken,
        isActive: store.isActive,
      },
    });

    await prisma.storeSyncState.upsert({
      where: { storeId: store.id },
      create: {
        storeId: store.id,
        syncToken: store.syncToken,
        lastSyncAt: new Date(),
        importedOrderCount: BigInt(0),
        syncStatus: SyncStatusEnum.pending,
      },
      update: {
        syncToken: store.syncToken,
      },
    });
  }

  await prisma.orderImport.upsert({
    where: {
      storeId_receipt: {
        storeId: seedStores[0].id,
        receipt: 'seed-etsy-101',
      },
    },
    create: {
      storeId: seedStores[0].id,
      syncToken: seedStores[0].syncToken,
      receipt: 'seed-etsy-101',
      validationStatus: ImportStatusEnum.success,
      orderId: 'etsy-seed-order-101',
      amount: 49.99,
      currency: 'USD',
      importedAtUtc: new Date(),
      attemptCount: 1,
    },
    update: {
      validationStatus: ImportStatusEnum.success,
      orderId: 'etsy-seed-order-101',
      amount: 49.99,
      currency: 'USD',
      importedAtUtc: new Date(),
      attemptCount: 1,
      lastErrorCode: null,
      lastErrorMessage: null,
      nextRetryAt: null,
    },
  });

  await prisma.orderImport.upsert({
    where: {
      storeId_receipt: {
        storeId: seedStores[0].id,
        receipt: 'seed-etsy-102',
      },
    },
    create: {
      storeId: seedStores[0].id,
      syncToken: seedStores[0].syncToken,
      receipt: 'seed-etsy-102',
      validationStatus: ImportStatusEnum.failed,
      attemptCount: 1,
      lastErrorCode: 'RECEIPT_INVALID',
      lastErrorMessage: 'Seed invalid receipt',
    },
    update: {
      validationStatus: ImportStatusEnum.failed,
      orderId: null,
      amount: null,
      currency: null,
      importedAtUtc: null,
      attemptCount: 1,
      lastErrorCode: 'RECEIPT_INVALID',
      lastErrorMessage: 'Seed invalid receipt',
      nextRetryAt: null,
    },
  });

  await prisma.orderImport.upsert({
    where: {
      storeId_receipt: {
        storeId: seedStores[1].id,
        receipt: 'seed-shop-2412',
      },
    },
    create: {
      storeId: seedStores[1].id,
      syncToken: seedStores[1].syncToken,
      receipt: 'seed-shop-2412',
      validationStatus: ImportStatusEnum.rate_limited,
      attemptCount: 2,
      nextRetryAt: new Date(Date.now() + 5 * 60 * 1000),
      lastErrorCode: 'RATE_LIMITED',
      lastErrorMessage: 'Seed rate-limited receipt',
    },
    update: {
      validationStatus: ImportStatusEnum.rate_limited,
      orderId: null,
      amount: null,
      currency: null,
      importedAtUtc: null,
      attemptCount: 2,
      nextRetryAt: new Date(Date.now() + 5 * 60 * 1000),
      lastErrorCode: 'RATE_LIMITED',
      lastErrorMessage: 'Seed rate-limited receipt',
    },
  });

  await prisma.storeSyncState.update({
    where: { storeId: seedStores[0].id },
    data: {
      importedOrderCount: BigInt(1),
      syncStatus: SyncStatusEnum.partial,
      lastSyncAt: new Date(),
    },
  });

  await prisma.storeSyncState.update({
    where: { storeId: seedStores[1].id },
    data: {
      importedOrderCount: BigInt(0),
      syncStatus: SyncStatusEnum.pending,
      lastSyncAt: new Date(),
    },
  });

  await prisma.storeSyncState.update({
    where: { storeId: seedStores[2].id },
    data: {
      importedOrderCount: BigInt(0),
      syncStatus: SyncStatusEnum.failed,
      lastSyncAt: new Date(),
    },
  });

  const seededEventCount = await prisma.syncEvent.count({
    where: {
      organizationId: seedStores[0].organizationId,
      storeId: seedStores[0].id,
      source: EventSourceEnum.api,
    },
  });

  if (seededEventCount === 0) {
    await prisma.syncEvent.createMany({
      data: [
        {
          organizationId: seedStores[0].organizationId,
          storeId: seedStores[0].id,
          eventType: SyncEventTypeEnum.sync_started,
          source: EventSourceEnum.api,
          payload: { marketplace: MarketplaceEnum.etsy, seed: true },
        },
        {
          organizationId: seedStores[0].organizationId,
          storeId: seedStores[0].id,
          eventType: SyncEventTypeEnum.sync_completed,
          source: EventSourceEnum.api,
          payload: { marketplace: MarketplaceEnum.etsy, seed: true },
        },
        {
          organizationId: seedStores[1].organizationId,
          storeId: seedStores[1].id,
          eventType: SyncEventTypeEnum.sync_failed,
          source: EventSourceEnum.worker,
          payload: { marketplace: MarketplaceEnum.shopify, seed: true },
        },
      ],
    });
  }

  console.log('Seed completed.');
  console.log(
    `Organizations: ${seedOrganizations.map((item) => item.id).join(', ')}`,
  );
  console.log(`Stores: ${seedStores.map((item) => item.id).join(', ')}`);
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
