import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Queue } from 'bullmq';
import { DeliveryStatusEnum } from '@prisma/client';
import {
  CALLBACK_DELIVERY_JOB,
  CALLBACK_DELIVERY_QUEUE,
} from '../common/queue.constants';
import { PrismaService } from '../prisma/prisma.service';

const MAX_CALLBACK_RETRIES = 8;

@Processor(CALLBACK_DELIVERY_QUEUE)
export class CallbackProcessor extends WorkerHost {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(CALLBACK_DELIVERY_QUEUE)
    private readonly callbackQueue: Queue,
  ) {
    super();
  }

  async process(job: Job<{ deliveryId: string }>): Promise<void> {
    if (job.name !== CALLBACK_DELIVERY_JOB) {
      return;
    }

    const deliveryId = BigInt(job.data.deliveryId);
    const delivery = await this.prisma.callbackDelivery.findUnique({
      where: { id: deliveryId },
      include: { event: true },
    });

    if (!delivery) {
      return;
    }

    const response = await this.sendCallback(delivery.targetUrl, {
      organizationId: delivery.organizationId,
      storeId: delivery.storeId,
      event: delivery.event.eventType,
    });

    if (response.ok) {
      await this.prisma.callbackDelivery.update({
        where: { id: delivery.id },
        data: {
          status: DeliveryStatusEnum.success,
          attemptCount: { increment: 1 },
          lastHttpStatus: response.status,
          nextRetryAt: null,
          lastError: null,
        },
      });
      return;
    }

    const updated = await this.prisma.callbackDelivery.update({
      where: { id: delivery.id },
      data: {
        status: DeliveryStatusEnum.failed,
        attemptCount: { increment: 1 },
        lastHttpStatus: response.status,
        lastError: response.error,
      },
    });

    if (updated.attemptCount >= MAX_CALLBACK_RETRIES) {
      return;
    }

    const delayMs = this.nextDelayMs(updated.attemptCount);
    const nextRetryAt = new Date(Date.now() + delayMs);

    await this.prisma.callbackDelivery.update({
      where: { id: delivery.id },
      data: {
        status: DeliveryStatusEnum.pending,
        nextRetryAt,
      },
    });

    await this.callbackQueue.add(
      CALLBACK_DELIVERY_JOB,
      {
        deliveryId: delivery.id.toString(),
      },
      {
        delay: delayMs,
        removeOnComplete: 1000,
        removeOnFail: 2000,
        attempts: 1,
      },
    );
  }

  private nextDelayMs(attemptCount: number): number {
    const base = 1000;
    const cappedAttempts = Math.min(attemptCount, 6);
    const jitter = Math.floor(Math.random() * 400);
    return 2 ** cappedAttempts * base + jitter;
  }

  private async sendCallback(
    url: string,
    payload: { organizationId: string; storeId: string; event: string },
  ): Promise<{ ok: boolean; status: number | null; error: string | null }> {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (response.status === 200 || response.status === 201) {
        return { ok: true, status: response.status, error: null };
      }

      return {
        ok: false,
        status: response.status,
        error: `callback returned ${response.status}`,
      };
    } catch (error) {
      return {
        ok: false,
        status: null,
        error:
          error instanceof Error ? error.message : 'callback request failed',
      };
    }
  }
}
