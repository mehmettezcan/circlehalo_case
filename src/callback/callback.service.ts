import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { DeliveryStatusEnum, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CALLBACK_DELIVERY_JOB,
  CALLBACK_DELIVERY_QUEUE,
} from '../common/queue.constants';
import { CreateCallbackDto } from './dto/create-callback.dto';

@Injectable()
export class CallbackService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(CALLBACK_DELIVERY_QUEUE)
    private readonly callbackQueue: Queue,
  ) {}

  async upsertOrganizationCallback(dto: CreateCallbackDto) {
    return this.prisma.organizationCallback.upsert({
      where: {
        organizationId: dto.organizationId,
      },
      create: {
        organizationId: dto.organizationId,
        callbackUrl: dto.callbackUrl,
        isActive: dto.isActive ?? true,
      },
      update: {
        callbackUrl: dto.callbackUrl,
        isActive: dto.isActive ?? true,
      },
    });
  }

  async findByOrganizationId(organizationId: string) {
    return this.prisma.organizationCallback.findUnique({
      where: { organizationId },
    });
  }

  async queueDeliveryForEvent(
    eventId: bigint,
    tx?: Prisma.TransactionClient | PrismaService,
  ) {
    const db = (tx ?? this.prisma) as Prisma.TransactionClient | PrismaService;

    const event = await db.syncEvent.findUnique({
      where: { id: eventId },
      include: {
        organization: {
          include: {
            callback: true,
          },
        },
      },
    });

    if (
      !event?.organization.callback ||
      !event.organization.callback.isActive
    ) {
      return null;
    }

    const delivery = await db.callbackDelivery.upsert({
      where: {
        eventId_targetUrl: {
          eventId,
          targetUrl: event.organization.callback.callbackUrl,
        },
      },
      create: {
        eventId,
        organizationId: event.organizationId,
        storeId: event.storeId,
        targetUrl: event.organization.callback.callbackUrl,
        status: DeliveryStatusEnum.pending,
      },
      update: {
        status: DeliveryStatusEnum.pending,
        nextRetryAt: null,
      },
    });

    await this.callbackQueue.add(
      CALLBACK_DELIVERY_JOB,
      {
        deliveryId: delivery.id.toString(),
      },
      {
        removeOnComplete: 1000,
        removeOnFail: 2000,
        attempts: 1,
      },
    );

    return delivery;
  }
}
