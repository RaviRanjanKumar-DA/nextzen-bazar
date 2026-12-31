import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
  PayloadTooLargeException,
} from '@nestjs/common';
import type { Request, Response } from 'express';

/** The body parser's own error, thrown before any route runs. */
const isTooLarge = (e: unknown) =>
  e instanceof Error && (e as Error & { type?: string }).type === 'entity.too.large';

/**
 * Every error leaves the API in one shape:
 * { "error": { "status": 404, "code": "NOT_FOUND", "message": "...", "details"?: ..., "requestId": "..." } }
 * Unexpected errors are logged in full but never leak internals to the client.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request & { id?: string }>();

    if (isTooLarge(exception)) exception = new PayloadTooLargeException('This file is too large');
    const status =
      exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

    let message = 'Something went wrong. Please try again.';
    let details: unknown;
    if (exception instanceof HttpException) {
      const body = exception.getResponse();
      if (typeof body === 'string') message = body;
      else if (body && typeof body === 'object') {
        const b = body as { message?: unknown; details?: unknown };
        if (Array.isArray(b.message)) {
          message = 'Validation failed';
          details = b.message;
        } else if (typeof b.message === 'string') message = b.message;
        if (b.details !== undefined) details = b.details;
      }
    } else {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    }

    res.status(status).json({
      error: {
        status,
        code: HttpStatus[status] ?? 'ERROR',
        message,
        ...(details !== undefined ? { details } : {}),
        requestId: req.id,
      },
    });
  }
}
