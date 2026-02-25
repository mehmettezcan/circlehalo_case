import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { AppLoggerService } from './app-logger.service';

@Injectable()
export class RequestLoggingMiddleware implements NestMiddleware {
  constructor(private readonly logger: AppLoggerService) {}

  use(req: Request, res: Response, next: NextFunction) {
    const startedAt = Date.now();

    res.on('finish', () => {
      const durationMs = Date.now() - startedAt;
      this.logger.log(
        {
          type: 'http',
          method: req.method,
          path: req.originalUrl,
          statusCode: res.statusCode,
          durationMs,
          ip: req.ip,
          userAgent: req.headers['user-agent'] ?? null,
        },
        'HTTP',
      );
    });

    next();
  }
}
