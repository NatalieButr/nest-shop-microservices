import { JwtPayload, PublicUser } from '@app/common';
import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ApiErrorResponse } from '../openapi/api-error.dto';
import { BEARER_AUTH, COOKIE_AUTH } from '../openapi/openapi';
import { UsersClient } from './users.client';

@ApiTags('users')
@ApiBearerAuth(BEARER_AUTH)
@ApiCookieAuth(COOKIE_AUTH)
@ApiUnauthorizedResponse({
  type: ApiErrorResponse,
  description: 'Missing, invalid or expired token',
})
@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly users: UsersClient) {}

  /** The signed-in user. */
  @Get('me')
  me(@CurrentUser() user: JwtPayload): Promise<PublicUser> {
    return this.users.findById(user.sub);
  }
}
