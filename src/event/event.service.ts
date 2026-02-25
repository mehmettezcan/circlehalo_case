import { Injectable } from '@nestjs/common';
import {
  EventSourceEnum,
  MarketplaceEnum,
  Prisma,
  SyncEventTypeEnum,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export type EmitSyncEventInput = {
  organizationId: string;
  storeId: string;
  eventType: SyncEventTypeEnum;
  source: EventSourceEnum;
  marketplace: MarketplaceEnum;
  tx?: Prisma.TransactionClient | PrismaService;
};

@Injectable()
export class EventService {
  constructor(private readonly prisma: PrismaService) {}

  async emitSyncEvent(input: EmitSyncEventInput) {
    const db = (input.tx ?? this.prisma) as
      | Prisma.TransactionClient
      | PrismaService;

    return db.syncEvent.create({
      data: {
        organizationId: input.organizationId,
        storeId: input.storeId,
        eventType: input.eventType,
        source: input.source,
        payload: {
          marketplace: input.marketplace,
        },
      },
    });
  }

  async findAll(limit = 100) {
    const events = await this.prisma.syncEvent.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    return events.map((event) => ({
      ...event,
      id: event.id.toString(),
    }));
  }
}
