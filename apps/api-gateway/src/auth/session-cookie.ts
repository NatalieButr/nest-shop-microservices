import { readPositiveInt, SessionTokens } from '@app/common';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Request, Response } from 'express';

export const SESSION_COOKIE = 'access_token';
export const REFRESH_COOKIE = 'refresh_token';

/**
 * The browser session, two httpOnly cookies that page scripts cannot read, sent only over HTTPS
 * (Secure; browsers allow it on http://localhost) and never on cross-site requests (SameSite=Strict,
 * which also blocks CSRF):
 * - access_token: the short-lived JWT, sent to the whole API (Path=/api);
 * - refresh_token: long-lived, sent only to /api/auth (refresh, logout), never to other endpoints.
 */
@Injectable()
export class SessionCookie {
  private readonly base: CookieOptions;
  private readonly accessMaxAgeMs: number;
  private readonly refreshMaxAgeMs: number;

  constructor(config: ConfigService) {
    this.accessMaxAgeMs = readPositiveInt(config, 'JWT_EXPIRES_IN_SECONDS', 900) * 1000;
    this.refreshMaxAgeMs =
      readPositiveInt(config, 'REFRESH_TOKEN_TTL_SECONDS', 30 * 24 * 60 * 60) * 1000;
    this.base = {
      httpOnly: true,
      secure: config.get<string>('SESSION_COOKIE_SECURE', 'true') !== 'false',
      sameSite: 'strict',
    };
  }

  set(res: Response, tokens: SessionTokens): void {
    res.cookie(SESSION_COOKIE, tokens.accessToken, {
      ...this.base,
      path: '/api',
      maxAge: this.accessMaxAgeMs,
    });
    res.cookie(REFRESH_COOKIE, tokens.refreshToken, {
      ...this.base,
      path: '/api/auth',
      maxAge: this.refreshMaxAgeMs,
    });
  }

  refreshTokenOf(req: Request): string | undefined {
    const cookies = req.cookies as Record<string, string | undefined> | undefined;
    return cookies?.[REFRESH_COOKIE] || undefined;
  }

  /** Must use the same path/flags as set(), otherwise the browser keeps the original cookies. */
  clear(res: Response): void {
    res.clearCookie(SESSION_COOKIE, { ...this.base, path: '/api' });
    res.clearCookie(REFRESH_COOKIE, { ...this.base, path: '/api/auth' });
  }
}
