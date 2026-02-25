import { Injectable, NotFoundException } from '@nestjs/common';
import {
  EventSourceEnum,
  ImportStatusEnum,
  Prisma,
  SyncEventTypeEnum,
  SyncStatusEnum,
} from '@prisma/client';
import {
  defaultImportCounters,
  deriveSyncStatus,
  ImportCounters,
} from '../common/sync-status.util';
import { EventService } from '../event/event.service';
import { CallbackService } from '../callback/callback.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SyncStatusService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventService: EventService,
    private readonly callbackService: CallbackService,
  ) {}

  async getBySyncToken(syncToken: string) {
    const store = await this.prisma.store.findUnique({
      where: { syncToken },
      include: {
        syncState: true,
      },
    });

    if (!store) {
      throw new NotFoundException('Store not found for syncToken');
    }

    if (!store.syncState) {
      await this.prisma.storeSyncState.create({
        data: {
          storeId: store.id,
          syncToken: store.syncToken,
          syncStatus: SyncStatusEnum.pending,
          importedOrderCount: BigInt(0),
          lastSyncAt: null,
        },
      });
    }

    const current = await this.prisma.storeSyncState.findUnique({
      where: { storeId: store.id },
    });

    if (!current) {
      throw new NotFoundException('Sync state not found');
    }

    return {
      syncToken,
      lastSyncAt: current.lastSyncAt,
      importedOrderCount: Number(current.importedOrderCount),
      syncStatus: current.syncStatus,
    };
  }

  async refreshStoreSyncState(
    storeId: string,
    syncToken: string,
    source: EventSourceEnum,
    tx?: Prisma.TransactionClient | PrismaService,
  ) {
    const db = (tx ?? this.prisma) as Prisma.TransactionClient | PrismaService;

    const [store, grouped] = await Promise.all([
      db.store.findUnique({
        where: { id: storeId },
        include: { syncState: true },
      }),
      db.orderImport.groupBy({
        by: ['validationStatus'],
        where: { storeId, syncToken },
        _count: { _all: true },
      }),
    ]);

    if (!store) {
      throw new NotFoundException('Store not found');
    }

    const counters = grouped.reduce<ImportCounters>((acc, item) => {
      const key = item.validationStatus as keyof ImportCounters;
      acc[key] = item._count._all;
      return acc;
    }, defaultImportCounters());

    const nextStatus = deriveSyncStatus(counters);
    const successCount = counters.success;
    const previousStatus = store.syncState?.syncStatus;

    const syncState = await db.storeSyncState.upsert({
      where: {
        storeId,
      },
      create: {
        storeId,
        syncToken,
        lastSyncAt: store.lastSyncAt,
        importedOrderCount: BigInt(successCount),
        syncStatus: nextStatus,
      },
      update: {
        syncToken,
        lastSyncAt: store.lastSyncAt,
        importedOrderCount: BigInt(successCount),
        syncStatus: nextStatus,
      },
    });

    if (previousStatus !== nextStatus) {
      const eventType = this.mapStatusToEvent(nextStatus);
      if (eventType) {
        const event = await this.eventService.emitSyncEvent({
          organizationId: store.organizationId,
          storeId: store.id,
          eventType,
          source,
          marketplace: store.marketplace,
          tx: db,
        });

        await this.callbackService.queueDeliveryForEvent(event.id, db);
      }
    }

    return syncState;
  }

  private mapStatusToEvent(status: SyncStatusEnum): SyncEventTypeEnum | null {
    if (status === SyncStatusEnum.success) {
      return SyncEventTypeEnum.sync_completed;
    }

    if (status === SyncStatusEnum.failed) {
      return SyncEventTypeEnum.sync_failed;
    }

    if (
      status === SyncStatusEnum.pending ||
      status === SyncStatusEnum.partial
    ) {
      return SyncEventTypeEnum.sync_started;
    }

    return null;
  }

  isRetryableImportStatus(status: ImportStatusEnum): boolean {
    return (
      status === ImportStatusEnum.pending ||
      status === ImportStatusEnum.failed ||
      status === ImportStatusEnum.rate_limited
    );
  }
}
