import {
  CallHandler,
  ExecutionContext,
  HttpException,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest();
    const response = http.getResponse();
    const { method, url } = request;
    const startedAt = Date.now();

    this.logger.log(`--> ${method} ${url}`);

    return next.handle().pipe(
      tap({
        next: () => {
          this.logger.log(
            `<-- ${method} ${url} ${response.statusCode} ${Date.now() - startedAt}ms`,
          );
        },
        error: (error: unknown) => {
          const status = error instanceof HttpException ? error.getStatus() : 500;
          this.logger.warn(`<-- ${method} ${url} ${status} ${Date.now() - startedAt}ms`);
        },
      }),
    );
  }
}