import { Injectable, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleDestroy {
  readonly client: Redis;

  constructor() {
    const redisUrl = process.env.REDIS_URL;
    this.client = redisUrl
      ? new Redis(redisUrl, { maxRetriesPerRequest: null })
      : new Redis({
          host: '127.0.0.1',
          port: 6379,
          maxRetriesPerRequest: null,
        });
  }

  async onModuleDestroy() {
    await this.client.quit();
  }
}
