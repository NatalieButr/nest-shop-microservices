import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Response } from 'express';

export const SESSION_COOKIE = 'access_token';

/**
 * The browser session: the JWT in a cookie that page scripts cannot read (httpOnly), sent only over
 * HTTPS (Secure; browsers allow it on http://localhost), never on cross-site requests (SameSite=Strict,
 * which also blocks CSRF) and only to the API (Path=/api).
 */
@Injectable()
export class SessionCookie {
  private readonly options: CookieOptions;
  private readonly maxAgeMs: number;

  constructor(config: ConfigService) {
    this.maxAgeMs = Number(config.get('JWT_EXPIRES_IN_SECONDS', 3600)) * 1000;
    this.options = {
      httpOnly: true,
      secure: config.get<string>('SESSION_COOKIE_SECURE', 'true') !== 'false',
      sameSite: 'strict',
      path: '/api',
    };
  }

  set(res: Response, token: string): void {
    res.cookie(SESSION_COOKIE, token, { ...this.options, maxAge: this.maxAgeMs });
  }

  /** Must use the same path/flags as set(), otherwise the browser keeps the original cookie. */
  clear(res: Response): void {
    res.clearCookie(SESSION_COOKIE, this.options);
  }
}
