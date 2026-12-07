import { AccessTokenResponse, LoginDto, PublicUser, RegisterDto } from '@app/common';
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
    return this.request<AccessTokenResponse>('POST', '/auth/login', { data: dto });
  }

  findById(id: string) {
    return this.request<PublicUser>('GET', `/users/${id}`);
  }
}
