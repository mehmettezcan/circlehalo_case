import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Request, Response } from 'express';
import {
  PrismaClientInitializationError,
  PrismaClientKnownRequestError,
  PrismaClientValidationError,
} from '@prisma/client/runtime/client';

type ErrorPayload = {
  statusCode: number;
  error: string;
  message: string;
  code?: string;
  details?: unknown;
  path: string;
  timestamp: string;
};

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const payload = this.resolveException(exception, request.url);
    response.status(payload.statusCode).json(payload);
  }

  private resolveException(exception: unknown, path: string): ErrorPayload {
    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const body = exception.getResponse();
      const message =
        typeof body === 'string'
          ? body
          : ((body as { message?: string | string[] }).message ??
            'İstek hatalı.');

      return {
        statusCode,
        error: HttpStatus[statusCode] ?? 'HTTP_ERROR',
        message: Array.isArray(message) ? message.join(', ') : message,
        path,
        timestamp: new Date().toISOString(),
      };
    }

    if (exception instanceof PrismaClientKnownRequestError) {
      return this.fromPrismaKnownError(exception, path);
    }

    if (exception instanceof PrismaClientInitializationError) {
      return {
        statusCode: HttpStatus.SERVICE_UNAVAILABLE,
        error: 'DATABASE_INIT_ERROR',
        message:
          'Veritabanı bağlantısı başlatılamadı. DATABASE_URL ve DB kullanıcı yetkilerini kontrol edin.',
        code: exception.errorCode,
        path,
        timestamp: new Date().toISOString(),
      };
    }

    if (exception instanceof PrismaClientValidationError) {
      return {
        statusCode: HttpStatus.BAD_REQUEST,
        error: 'PRISMA_VALIDATION_ERROR',
        message: 'İstek verisi veritabanı şemasına uygun değil.',
        path,
        timestamp: new Date().toISOString(),
      };
    }

    const unknown = exception as { message?: string };
    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: 'INTERNAL_SERVER_ERROR',
      message: unknown?.message ?? 'Beklenmeyen bir hata oluştu.',
      path,
      timestamp: new Date().toISOString(),
    };
  }

  private fromPrismaKnownError(
    error: PrismaClientKnownRequestError,
    path: string,
  ): ErrorPayload {
    const driverCause = (
      error.meta as { driverAdapterError?: { cause?: unknown } } | undefined
    )?.driverAdapterError?.cause as
      | {
          originalCode?: string;
          originalMessage?: string;
          table?: string;
          constraint?: unknown;
        }
      | undefined;

    const originalCode = driverCause?.originalCode;

    if (error.code === 'P2002') {
      return {
        statusCode: HttpStatus.CONFLICT,
        error: 'UNIQUE_CONSTRAINT_VIOLATION',
        message:
          'Bu kayıt zaten mevcut. Aynı benzersiz alanlarla tekrar kayıt açılamaz.',
        code: error.code,
        details: error.meta,
        path,
        timestamp: new Date().toISOString(),
      };
    }

    if (error.code === 'P2003' || originalCode === '23503') {
      return {
        statusCode: HttpStatus.BAD_REQUEST,
        error: 'FOREIGN_KEY_VIOLATION',
        message:
          'Bağlı kayıt bulunamadı. Önce ilişkili kaydı oluşturmanız gerekiyor (örn. organization).',
        code: error.code,
        details: error.meta,
        path,
        timestamp: new Date().toISOString(),
      };
    }

    if (error.code === 'P2025') {
      return {
        statusCode: HttpStatus.NOT_FOUND,
        error: 'RECORD_NOT_FOUND',
        message: 'İstenen kayıt bulunamadı.',
        code: error.code,
        details: error.meta,
        path,
        timestamp: new Date().toISOString(),
      };
    }

    if (error.code === 'P1010' || originalCode === '28000') {
      return {
        statusCode: HttpStatus.SERVICE_UNAVAILABLE,
        error: 'DATABASE_ACCESS_DENIED',
        message:
          'Veritabanına erişim reddedildi. Kullanıcı/şifre/rol ayarlarını kontrol edin.',
        code: error.code,
        details: driverCause ?? error.meta,
        path,
        timestamp: new Date().toISOString(),
      };
    }

    if (error.code === 'P2021' || originalCode === '42P01') {
      return {
        statusCode: HttpStatus.SERVICE_UNAVAILABLE,
        error: 'TABLE_NOT_FOUND',
        message:
          'Gerekli tablo bulunamadı. DB şemasını yüklediğinizden emin olun (schema.sql).',
        code: error.code,
        details: driverCause ?? error.meta,
        path,
        timestamp: new Date().toISOString(),
      };
    }

    return {
      statusCode: HttpStatus.BAD_REQUEST,
      error: 'PRISMA_REQUEST_ERROR',
      message: 'Veritabanı isteği işlenemedi.',
      code: error.code,
      details: error.meta,
      path,
      timestamp: new Date().toISOString(),
    };
  }
}
