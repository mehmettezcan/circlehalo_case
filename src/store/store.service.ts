import { Injectable } from '@nestjs/common';
import { SyncStatusEnum } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateStoreDto } from './dto/create-store.dto';
import { UpdateStoreDto } from './dto/update-store.dto';

@Injectable()
export class StoreService {
  constructor(private readonly prisma: PrismaService) {}

  async register(createStoreDto: CreateStoreDto) {
    const normalizedCurrency = createStoreDto.currency.toUpperCase();

    const existingActive = await this.prisma.store.findFirst({
      where: {
        organizationId: createStoreDto.organizationId,
        marketplace: createStoreDto.marketplace,
        externalStoreId: createStoreDto.externalStoreId,
        isActive: true,
      },
    });

    const store = existingActive
      ? await this.prisma.store.update({
          where: { id: existingActive.id },
          data: {
            storeName: createStoreDto.storeName,
            accessToken: createStoreDto.accessToken,
            currency: normalizedCurrency,
          },
        })
      : await this.prisma.store.create({
          data: {
            organizationId: createStoreDto.organizationId,
            marketplace: createStoreDto.marketplace,
            externalStoreId: createStoreDto.externalStoreId,
            isActive: true,
            storeName: createStoreDto.storeName,
            accessToken: createStoreDto.accessToken,
            currency: normalizedCurrency,
          },
        });

    await this.prisma.storeSyncState.upsert({
      where: {
        storeId: store.id,
      },
      create: {
        storeId: store.id,
        syncToken: store.syncToken,
        syncStatus: SyncStatusEnum.pending,
        importedOrderCount: BigInt(0),
        lastSyncAt: store.lastSyncAt,
      },
      update: {
        syncToken: store.syncToken,
      },
    });

    return store;
  }

  findAll() {
    return this.prisma.store.findMany({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  findOne(id: string) {
    return this.prisma.store.findUnique({ where: { id } });
  }

  async update(id: string, updateStoreDto: UpdateStoreDto) {
    return this.prisma.store.update({
      where: { id },
      data: {
        storeName: updateStoreDto.storeName,
        accessToken: updateStoreDto.accessToken,
        currency: updateStoreDto.currency?.toUpperCase(),
      },
    });
  }

  async remove(id: string) {
    return this.prisma.store.update({
      where: { id },
      data: { isActive: false },
    });
  }
}
