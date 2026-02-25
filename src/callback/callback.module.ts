import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { CallbackService } from './callback.service';
import { CallbackController } from './callback.controller';
import { CALLBACK_DELIVERY_QUEUE } from '../common/queue.constants';
import { CallbackProcessor } from './callback.processor';

@Module({
  imports: [
    BullModule.registerQueue({
      name: CALLBACK_DELIVERY_QUEUE,
    }),
  ],
  controllers: [CallbackController],
  providers: [CallbackService, CallbackProcessor],
  exports: [CallbackService],
})
export class CallbackModule {}
