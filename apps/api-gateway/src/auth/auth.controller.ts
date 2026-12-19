import { AccessTokenResponse, LoginDto, PublicUser, RegisterDto } from '@app/common';
import { Body, Controller, HttpCode, HttpStatus, Post, Res } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { ApiErrorResponse } from '../openapi/api-error.dto';
import { UsersClient } from '../users/users.client';
import { AuthThrottle } from './auth-throttle';
import { SESSION_COOKIE, SessionCookie } from './session-cookie';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly users: UsersClient,
    private readonly session: SessionCookie,
  ) {}

  /** Create an account. Does not sign in: call login afterwards. */
  @Post('register')
  @AuthThrottle()
  @ApiBadRequestResponse({ type: ApiErrorResponse, description: 'Validation failed' })
  @ApiConflictResponse({ type: ApiErrorResponse, description: 'Email is already registered' })
  register(@Body() dto: RegisterDto): Promise<PublicUser> {
    return this.users.register(dto);
  }

  /**
   * Sign in. Browsers get the session as an httpOnly cookie; API clients can use the token
   * from the body as `Authorization: Bearer <token>`.
   */
  @Post('login')
  @AuthThrottle()
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({
    type: AccessTokenResponse,
    headers: {
      'Set-Cookie': {
        description: `${SESSION_COOKIE}=<jwt>; HttpOnly; Secure; SameSite=Strict; Path=/api; Max-Age=<token lifetime>`,
        schema: { type: 'string' },
      },
    },
  })
  @ApiBadRequestResponse({ type: ApiErrorResponse, description: 'Validation failed' })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponse,
    description: 'Wrong email or password (same answer for both)',
  })
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AccessTokenResponse> {
    const result = await this.users.login(dto);
    this.session.set(res, result.accessToken);
    return result;
  }

  /** Sign out: clears the session cookie. Safe to call without a session. */
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Session cookie cleared' })
  logout(@Res({ passthrough: true }) res: Response): void {
    this.session.clear(res);
  }
}
