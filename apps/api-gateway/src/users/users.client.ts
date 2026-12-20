import { LoginDto, PublicUser, RegisterDto, SessionTokens } from '@app/common';
import { HttpService } from '@nestjs/axios';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DownstreamClient } from '../common/downstream-client';

@Injectable()
export class UsersClient extends DownstreamClient {
  constructor(http: HttpService, config: ConfigService) {
    super(http, config.get<string>('USERS_SERVICE_URL', 'http://localhost:3001'), 'users-service');
  }

  register(dto: RegisterDto) {
    return this.request<PublicUser>('POST', '/auth/register', { data: dto });
  }

  login(dto: LoginDto) {
    return this.request<SessionTokens>('POST', '/auth/login', { data: dto });
  }

  refresh(refreshToken: string) {
    return this.request<SessionTokens>('POST', '/auth/refresh', { data: { refreshToken } });
  }

  logout(refreshToken: string) {
    return this.request<void>('POST', '/auth/logout', { data: { refreshToken } });
  }

  findById(id: string) {
    return this.request<PublicUser>('GET', `/users/${id}`);
  }
}
