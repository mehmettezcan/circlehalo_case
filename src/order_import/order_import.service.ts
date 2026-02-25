import { Injectable, NotFoundException } from '@nestjs/common';
import { EventSourceEnum, ImportStatusEnum, OrderImport } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MockMarketplaceService } from '../common/mock-marketplace.service';
import { formatUtc } from '../common/marketplace.types';
import { SyncStatusService } from '../sync_status/sync_status.service';
import { CreateOrderImportDto } from './dto/create-order_import.dto';
import { GetOrderImportDto } from './dto/get-order-import.dto';

@Injectable()
export class OrderImportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly marketplaceService: MockMarketplaceService,
    private readonly syncStatusService: SyncStatusService,
  ) {}

  async create(createOrderImportDto: CreateOrderImportDto) {
    const store = await this.prisma.store.findUnique({
      where: { syncToken: createOrderImportDto.syncToken },
    });

    if (!store) {
      throw new NotFoundException('Store not found for syncToken');
    }

    const verification = await this.marketplaceService.validateReceipt(
      store.marketplace,
      createOrderImportDto.receipt,
      store.currency,
    );

    const now = new Date();
    const mockImportedAt = now;

    const updatedImport = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.orderImport.findUnique({
        where: {
          storeId_receipt: {
            storeId: store.id,
            receipt: createOrderImportDto.receipt,
          },
        },
      });

      const baseUpdate = {
        lastErrorCode: null,
        lastErrorMessage: null,
        nextRetryAt: null,
      };

      const result = verification.rateLimited
        ? await tx.orderImport.upsert({
            where: {
              storeId_receipt: {
                storeId: store.id,
                receipt: createOrderImportDto.receipt,
              },
            },
            create: {
              storeId: store.id,
              syncToken: store.syncToken,
              receipt: createOrderImportDto.receipt,
              validationStatus: ImportStatusEnum.rate_limited,
              attemptCount: 1,
              lastErrorCode: 'RATE_LIMITED',
              lastErrorMessage: 'Mock marketplace rate limited request',
              nextRetryAt: new Date(now.getTime() + 60_000),
            },
            update: {
              validationStatus: ImportStatusEnum.rate_limited,
              orderId: null,
              amount: null,
              currency: null,
              importedAtUtc: null,
              attemptCount: (existing?.attemptCount ?? 0) + 1,
              lastErrorCode: 'RATE_LIMITED',
              lastErrorMessage: 'Mock marketplace rate limited request',
              nextRetryAt: new Date(now.getTime() + 60_000),
            },
          })
        : verification.validation.status
          ? await tx.orderImport.upsert({
              where: {
                storeId_receipt: {
                  storeId: store.id,
                  receipt: createOrderImportDto.receipt,
                },
              },
              create: {
                storeId: store.id,
                syncToken: store.syncToken,
                receipt: createOrderImportDto.receipt,
                validationStatus: ImportStatusEnum.success,
                orderId: verification.validation.orderId,
                amount: verification.validation.amount,
                currency: verification.validation.currency,
                importedAtUtc: mockImportedAt,
                attemptCount: 1,
                ...baseUpdate,
              },
              update: {
                validationStatus: ImportStatusEnum.success,
                orderId: verification.validation.orderId,
                amount: verification.validation.amount,
                currency: verification.validation.currency,
                importedAtUtc: mockImportedAt,
                attemptCount: (existing?.attemptCount ?? 0) + 1,
                ...baseUpdate,
              },
            })
          : await tx.orderImport.upsert({
              where: {
                storeId_receipt: {
                  storeId: store.id,
                  receipt: createOrderImportDto.receipt,
                },
              },
              create: {
                storeId: store.id,
                syncToken: store.syncToken,
                receipt: createOrderImportDto.receipt,
                validationStatus: ImportStatusEnum.failed,
                attemptCount: 1,
                lastErrorCode: 'RECEIPT_INVALID',
                lastErrorMessage: 'Mock marketplace validation returned false',
              },
              update: {
                validationStatus: ImportStatusEnum.failed,
                orderId: null,
                amount: null,
                currency: null,
                importedAtUtc: null,
                attemptCount: (existing?.attemptCount ?? 0) + 1,
                lastErrorCode: 'RECEIPT_INVALID',
                lastErrorMessage: 'Mock marketplace validation returned false',
                nextRetryAt: null,
              },
            });

      await tx.store.update({
        where: { id: store.id },
        data: { lastSyncAt: now },
      });

      await this.syncStatusService.refreshStoreSyncState(
        store.id,
        store.syncToken,
        EventSourceEnum.api,
        tx,
      );

      return result;
    });

    return this.toClientImportResult(updatedImport);
  }

  async find(query: GetOrderImportDto) {
    if (!query.syncToken) {
      const importLogs = await this.prisma.orderImport.findMany({
        orderBy: { createdAt: 'desc' },
      });

      return {
        items: importLogs.map((item) => this.toClientImportResult(item)),
      };
    }

    const store = await this.prisma.store.findUnique({
      where: { syncToken: query.syncToken },
    });

    if (!store) {
      throw new NotFoundException('Store not found for syncToken');
    }

    if (query.receipt) {
      const importLog = await this.prisma.orderImport.findUnique({
        where: {
          storeId_receipt: {
            storeId: store.id,
            receipt: query.receipt,
          },
        },
      });

      if (!importLog) {
        return { status: false };
      }

      return this.toClientImportResult(importLog);
    }

    const importLogs = await this.prisma.orderImport.findMany({
      where: { storeId: store.id },
      orderBy: { createdAt: 'desc' },
    });

    return {
      items: importLogs.map((item) => this.toClientImportResult(item)),
    };
  }

  private toClientImportResult(importLog: OrderImport) {
    if (
      importLog.validationStatus === ImportStatusEnum.success &&
      importLog.orderId &&
      importLog.amount &&
      importLog.currency &&
      importLog.importedAtUtc
    ) {
      return {
        status: true,
        orderId: importLog.orderId,
        amount: Number(importLog.amount),
        currency: importLog.currency,
        importedAt: formatUtc(importLog.importedAtUtc),
      };
    }

    return { status: false };
  }
}
