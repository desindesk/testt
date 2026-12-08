import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import { Request, Response } from 'express';
import { DomainError } from '@cwos/domain';
import crypto from 'node:crypto';

@Catch()
export class DomainExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();
    const requestId =
      (req.headers['x-request-id'] as string | undefined) ?? crypto.randomUUID();

    if (exception instanceof DomainError) {
      res.status(exception.statusCode).json({
        code: exception.code,
        message: exception.message,
        statusCode: exception.statusCode,
        retryable: exception.retryable,
        requestId,
        ...(exception.details ? { details: exception.details } : {})
      });
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      res.status(status).json({
        code: `HTTP_${status}`,
        message: exception.message,
        statusCode: status,
        retryable: status === 429 || status >= 500,
        requestId
      });
      return;
    }

    // Never leak internal SQL errors, stack traces, or hidden paths to callers
    console.error(`[api-error] requestId=${requestId}`, exception);
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred',
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      retryable: true,
      requestId
    });
  }
}
