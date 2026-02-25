import { Injectable, Logger } from '@nestjs/common';
import {
  EventSourceEnum,
  ImportStatusEnum,
  SyncStatusEnum,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MockMarketplaceService } from '../common/mock-marketplace.service';
import { SyncStatusService } from '../sync_status/sync_status.service';
import { RedisService } from '../redis/redis.service';

const LOCK_TTL_MS = 30000;

@Injectable()
export class WorkerService {
  private readonly logger = new Logger(WorkerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly marketplaceService: MockMarketplaceService,
    private readonly syncStatusService: SyncStatusService,
  ) {}

  async runBatch(batchSize = 500) {
    const now = new Date();
    const candidateStoreStates = await this.prisma.storeSyncState.findMany({
      where: {
        syncStatus: {
          in: [SyncStatusEnum.pending, SyncStatusEnum.failed],
        },
      },
      orderBy: [{ updatedAt: 'asc' }, { storeId: 'asc' }],
      take: batchSize,
    });

    let processed = 0;
    let skippedLocked = 0;
    let rateLimited = 0;

    for (const state of candidateStoreStates) {
      const lockKey = `lock:store:${state.storeId}`;
      const lockValue = `${Date.now()}-${Math.random()}`;

      const acquired = await this.redis.client.set(
        lockKey,
        lockValue,
        'PX',
        LOCK_TTL_MS,
        'NX',
      );

      if (acquired !== 'OK') {
        skippedLocked += 1;
        continue;
      }

      try {
        const result = await this.processStore(
          state.storeId,
          state.syncToken,
          now,
        );
        if (result !== 'no_work') {
          processed += 1;
          if (result === 'rate_limited') {
            rateLimited += 1;
          }
        }
      } catch (error) {
        this.logger.error(
          `Failed to process store ${state.storeId}`,
          error instanceof Error ? error.stack : undefined,
        );
      } finally {
        await this.releaseLock(lockKey, lockValue);
      }
    }

    return {
      scanned: candidateStoreStates.length,
      processed,
      skippedLocked,
      rateLimited,
    };
  }

  private async processStore(
    storeId: string,
    syncToken: string,
    now: Date,
  ): Promise<'processed' | 'rate_limited' | 'no_work'> {
    const orderImport = await this.prisma.orderImport.findFirst({
      where: {
        storeId,
        syncToken,
        validationStatus: {
          in: [
            ImportStatusEnum.pending,
            ImportStatusEnum.failed,
            ImportStatusEnum.rate_limited,
          ],
        },
        OR: [{ nextRetryAt: null }, { nextRetryAt: { lte: now } }],
      },
      orderBy: [{ nextRetryAt: 'asc' }, { id: 'asc' }],
      include: { store: true },
    });

    if (!orderImport) {
      return 'no_work';
    }

    const verification = await this.marketplaceService.validateReceipt(
      orderImport.store.marketplace,
      orderImport.receipt,
      orderImport.store.currency,
    );

    if (verification.rateLimited) {
      const nextRetryAt = new Date(
        now.getTime() + this.nextRetryDelayMs(orderImport.attemptCount),
      );

      await this.prisma.$transaction(async (tx) => {
        await tx.orderImport.update({
          where: { id: orderImport.id },
          data: {
            validationStatus: ImportStatusEnum.rate_limited,
            attemptCount: { increment: 1 },
            lastErrorCode: 'RATE_LIMITED',
            lastErrorMessage: 'Mock marketplace rate limited request',
            nextRetryAt,
          },
        });

        await this.syncStatusService.refreshStoreSyncState(
          orderImport.storeId,
          orderImport.syncToken,
          EventSourceEnum.worker,
          tx,
        );
      });

      return 'rate_limited';
    }

    await this.prisma.$transaction(async (tx) => {
      if (verification.validation.status) {
        await tx.orderImport.update({
          where: { id: orderImport.id },
          data: {
            validationStatus: ImportStatusEnum.success,
            orderId: verification.validation.orderId,
            amount: verification.validation.amount,
            currency: verification.validation.currency,
            importedAtUtc: now,
            attemptCount: { increment: 1 },
            nextRetryAt: null,
            lastErrorCode: null,
            lastErrorMessage: null,
          },
        });
      } else {
        await tx.orderImport.update({
          where: { id: orderImport.id },
          data: {
            validationStatus: ImportStatusEnum.failed,
            orderId: null,
            amount: null,
            currency: null,
            importedAtUtc: null,
            attemptCount: { increment: 1 },
            nextRetryAt: null,
            lastErrorCode: 'RECEIPT_INVALID',
            lastErrorMessage: 'Mock marketplace validation returned false',
          },
        });
      }

      await tx.store.update({
        where: { id: orderImport.storeId },
        data: { lastSyncAt: now },
      });

      await this.syncStatusService.refreshStoreSyncState(
        orderImport.storeId,
        orderImport.syncToken,
        EventSourceEnum.worker,
        tx,
      );
    });

    return 'processed';
  }

  private nextRetryDelayMs(attemptCount: number): number {
    const capped = Math.min(attemptCount, 8);
    const jitter = Math.floor(Math.random() * 500);
    return 1000 * 2 ** capped + jitter;
  }

  private async releaseLock(lockKey: string, expectedValue: string) {
    const script = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
end
return 0
`;

    await this.redis.client.eval(script, 1, lockKey, expectedValue);
  }
}
