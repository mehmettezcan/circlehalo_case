import { ConsoleLogger, Injectable, LogLevel } from '@nestjs/common';

@Injectable()
export class AppLoggerService extends ConsoleLogger {
  constructor() {
    super('App');
    this.setLogLevels(this.resolveLogLevels(process.env.LOG_LEVEL));
  }

  override log(message: unknown, context?: string) {
    super.log(this.stringify(message), context);
  }

  override error(message: unknown, stack?: string, context?: string) {
    super.error(this.stringify(message), stack, context);
  }

  override warn(message: unknown, context?: string) {
    super.warn(this.stringify(message), context);
  }

  override debug(message: unknown, context?: string) {
    super.debug(this.stringify(message), context);
  }

  override verbose(message: unknown, context?: string) {
    super.verbose(this.stringify(message), context);
  }

  private stringify(message: unknown): string {
    if (typeof message === 'string') {
      return message;
    }
    try {
      return JSON.stringify(message);
    } catch {
      return String(message);
    }
  }

  private resolveLogLevels(logLevel?: string): LogLevel[] {
    const base: LogLevel[] = ['log', 'warn', 'error'];

    if (!logLevel) {
      return base;
    }

    const level = logLevel.toLowerCase();
    if (level === 'debug') {
      return [...base, 'debug'];
    }

    if (level === 'verbose') {
      return [...base, 'debug', 'verbose'];
    }

    if (level === 'error') {
      return ['error'];
    }

    if (level === 'warn') {
      return ['warn', 'error'];
    }

    return base;
  }
}
