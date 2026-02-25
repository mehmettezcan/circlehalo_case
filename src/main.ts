import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { createBullBoard } from '@bull-board/api';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { ExpressAdapter } from '@bull-board/express';
import { Queue } from 'bullmq';
import { AppModule } from './app.module';
import { PrismaService } from './prisma/prisma.service';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { AppLoggerService } from './logger/app-logger.service';
import { CALLBACK_DELIVERY_QUEUE } from './common/queue.constants';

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

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix('/v1/api');

  const logger = app.get(AppLoggerService);
  app.useLogger(logger);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.useGlobalFilters(new GlobalExceptionFilter());

  const swaggerConfig = new DocumentBuilder()
    .setTitle('CircleHalo API')
    .setDescription('Store sync and import endpoints')
    .setVersion('1.0.0')
    .build();
  const swaggerDocument = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('/v1/api/swagger', app, swaggerDocument);

  const callbackQueue = new Queue(CALLBACK_DELIVERY_QUEUE, {
    connection: redisConnectionFromEnv(),
  });
  const bullBoardAdapter = new ExpressAdapter();
  bullBoardAdapter.setBasePath('/v1/api/queues');
  createBullBoard({
    queues: [new BullMQAdapter(callbackQueue)],
    serverAdapter: bullBoardAdapter,
  });
  app.use('/v1/api/queues', bullBoardAdapter.getRouter());

  const prismaService = app.get(PrismaService);
  prismaService.enableShutdownHooks(app);

  await app.listen(process.env.PORT ?? 3000, () => {
    console.log(
      `Swagger running on http://localhost:${process.env.PORT ?? 3000}/v1/api/swagger`,
    );
    console.log(
      `Bull Board running on http://localhost:${process.env.PORT ?? 3000}/v1/api/queues`,
    );
  });
}

void bootstrap();
