import { AccessTokenResponse, LoginDto, PublicUser, RegisterDto } from '@app/common';
import { HttpService } from '@nestjs/axios';
import { HttpException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isAxiosError, Method } from 'axios';
import { firstValueFrom } from 'rxjs';

/**
 * HTTP client for users-service.
 * Downstream 4xx/5xx are passed through as-is; network errors and timeouts become 503.
 */
@Injectable()
export class UsersClient {
  private readonly logger = new Logger(UsersClient.name);
  private readonly baseUrl: string;

  constructor(
    private readonly http: HttpService,
    config: ConfigService,
  ) {
    this.baseUrl = config.get<string>('USERS_SERVICE_URL', 'http://localhost:3001');
  }

  register(dto: RegisterDto) {
    return this.request<PublicUser>('POST', '/auth/register', dto);
  }

  login(dto: LoginDto) {
    return this.request<AccessTokenResponse>('POST', '/auth/login', dto);
  }

  findById(id: string) {
    return this.request<PublicUser>('GET', `/users/${id}`);
  }

  private async request<T>(method: Method, path: string, data?: unknown): Promise<T> {
    try {
      const response = await firstValueFrom(
        this.http.request<T>({ method, url: `${this.baseUrl}${path}`, data }),
      );
      return response.data;
    } catch (error) {
      if (isAxiosError(error) && error.response) {
        throw new HttpException(error.response.data as Record<string, unknown>, error.response.status);
      }
      this.logger.error(`users-service request failed: ${method} ${path}`, error as Error);
      throw new ServiceUnavailableException('users-service is unavailable');
    }
  }
}
