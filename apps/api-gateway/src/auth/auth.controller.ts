import { AccessTokenResponse, LoginDto, PublicUser, RegisterDto } from '@app/common';
import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Logger,
  Post,
  Req,
  Res,
  HttpException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { ApiErrorResponse } from '../openapi/api-error.dto';
import { UsersClient } from '../users/users.client';
import { AuthThrottle } from './auth-throttle';
import { REFRESH_COOKIE, SESSION_COOKIE, SessionCookie } from './session-cookie';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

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
   * Sign in. Browsers get the session as httpOnly cookies (a short-lived access token and a refresh
   * token); API clients can use the access token from the body as `Authorization: Bearer <token>`.
   */
  @Post('login')
  @AuthThrottle()
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({
    type: AccessTokenResponse,
    headers: {
      'Set-Cookie': {
        description:
          `${SESSION_COOKIE}=<jwt>; HttpOnly; Secure; SameSite=Strict; Path=/api; Max-Age=<access token lifetime>, ` +
          `${REFRESH_COOKIE}=<token>; HttpOnly; Secure; SameSite=Strict; Path=/api/auth; Max-Age=<refresh token lifetime>`,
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
    const tokens = await this.users.login(dto);
    this.session.set(res, tokens);
    return { accessToken: tokens.accessToken };
  }

  /**
   * Renew the session from the refresh cookie: new access token, new refresh token (the old one stops
   * working). Browsers call it when the access token has expired (a 401).
   */
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: AccessTokenResponse, description: 'Both session cookies renewed' })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponse,
    description: 'No, unknown, expired or already used refresh token: sign in again',
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description:
      'A parallel request (another tab) renewed the session a moment ago: the cookies it set are ' +
      'valid, repeat the original call',
  })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AccessTokenResponse> {
    const refreshToken = this.session.refreshTokenOf(req);
    if (!refreshToken) throw new UnauthorizedException('No session');
    try {
      const tokens = await this.users.refresh(refreshToken);
      this.session.set(res, tokens);
      return { accessToken: tokens.accessToken };
    } catch (error) {
      // A dead refresh token stays dead: drop the cookies so the browser stops sending them.
      // Only then: on 409 another tab has just set fresh ones, on 503 the session may be fine.
      if (error instanceof HttpException && error.getStatus() === 401) {
        this.session.clear(res);
      }
      throw error;
    }
  }

  /** Sign out: ends the session on the server and clears both cookies. Safe to call without a session. */
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Session ended, cookies cleared' })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const refreshToken = this.session.refreshTokenOf(req);
    this.session.clear(res);
    if (!refreshToken) return;
    try {
      await this.users.logout(refreshToken);
    } catch (error) {
      // The cookies are gone either way; the server-side session then just expires.
      this.logger.warn(`Session not revoked on logout: ${String(error)}`);
    }
  }
}
