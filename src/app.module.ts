import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { PrismaModule } from './prisma/prisma.module';
import { RedisModule } from './redis/redis.module';
import { StoreModule } from './store/store.module';
import { OrderImportModule } from './order_import/order_import.module';
import { SyncStatusModule } from './sync_status/sync_status.module';
import { WorkerModule } from './worker/worker.module';
import { EventModule } from './event/event.module';
import { CallbackModule } from './callback/callback.module';
import { ReportingModule } from './reporting/reporting.module';
import { MockApiModule } from './mock_api/mock-api.module';
import { OrganizationModule } from './organization/organization.module';
import { ConfigModule } from '@nestjs/config';
import { AppLoggerService } from './logger/app-logger.service';
import { RequestLoggingMiddleware } from './logger/request-logging.middleware';

function redisConnectionFromEnv() {
  const redisUrl = process.env.REDIS_URL;

  if (!redisUrl) {
    return {
      host: '127.0.0.1',
      port: 6379,
      maxRetriesPerRequest: null,
    };
  }

  const parsed = new URL(redisUrl);
  return {
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : 6379,
    username: parsed.username || undefined,
    password: parsed.password || undefined,
    maxRetriesPerRequest: null,
  };
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    BullModule.forRoot({
      connection: redisConnectionFromEnv(),
    }),
    PrismaModule,
    RedisModule,
    StoreModule,
    OrderImportModule,
    SyncStatusModule,
    WorkerModule,
    EventModule,
    CallbackModule,
    ReportingModule,
    MockApiModule,
    OrganizationModule,
  ],
  providers: [AppLoggerService],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestLoggingMiddleware).forRoutes('*');
  }
}
