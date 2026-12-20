import { CORRELATION_ID_HEADER, currentCorrelationId } from '@app/common';
import { HttpService } from '@nestjs/axios';
import { HttpException, Logger, ServiceUnavailableException } from '@nestjs/common';
import { isAxiosError, Method } from 'axios';
import { firstValueFrom } from 'rxjs';

/**
 * Base HTTP client for an internal service.
 * Downstream 4xx/5xx are passed through as-is; network errors and timeouts become 503.
 */
export abstract class DownstreamClient {
  private readonly logger: Logger;

  protected constructor(
    private readonly http: HttpService,
    private readonly baseUrl: string,
    private readonly serviceName: string,
  ) {
    this.logger = new Logger(`${serviceName}Client`);
  }

  protected async request<T>(
    method: Method,
    path: string,
    options: { data?: unknown; headers?: Record<string, string> } = {},
  ): Promise<T> {
    try {
      const response = await firstValueFrom(
        this.http.request<T>({
          method,
          url: `${this.baseUrl}${path}`,
          data: options.data,
          headers: { ...options.headers, [CORRELATION_ID_HEADER]: currentCorrelationId() },
        }),
      );
      return response.data;
    } catch (error) {
      if (isAxiosError(error) && error.response) {
        throw new HttpException(
          error.response.data as Record<string, unknown>,
          error.response.status,
        );
      }
      this.logger.error(`${this.serviceName} request failed: ${method} ${path}`, error as Error);
      throw new ServiceUnavailableException(`${this.serviceName} is unavailable`);
    }
  }
}
