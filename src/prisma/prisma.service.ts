import {
  INestApplication,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error('DATABASE_URL is required to initialize PrismaClient.');
    }

    type PrismaPgCtor = new (options: { connectionString: string }) => unknown;

    let PrismaPg: PrismaPgCtor;
    try {
      const nodeRequire = eval('require') as NodeRequire;
      PrismaPg = nodeRequire('@prisma/adapter-pg').PrismaPg as PrismaPgCtor;
    } catch {
      throw new Error(
        'Prisma 7 requires @prisma/adapter-pg. Run: npm install @prisma/adapter-pg pg',
      );
    }

    super({
      adapter: new PrismaPg({ connectionString }) as never,
    });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  enableShutdownHooks(app: INestApplication) {
    const shutdown = async () => {
      await app.close();
    };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  }
}
