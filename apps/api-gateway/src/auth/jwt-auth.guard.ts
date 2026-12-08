import { JwtPayload } from '@app/common';
import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { SESSION_COOKIE } from './session-cookie';

export type AuthenticatedRequest = Request & { user: JwtPayload };

/** API clients send `Authorization: Bearer <jwt>`. */
function bearerToken(request: Request): string | undefined {
  const [type, token] = request.headers.authorization?.split(' ') ?? [];
  return type === 'Bearer' && token ? token : undefined;
}

/** The browser sends the httpOnly session cookie (parsed by cookie-parser). */
function sessionToken(request: Request): string | undefined {
  const cookies = request.cookies as Record<string, string | undefined> | undefined;
  return cookies?.[SESSION_COOKIE] || undefined;
}

/**
 * The gateway verifies the token itself (stateless JWT, shared secret),
 * so downstream services don't need to call users-service on every request.
 * The token comes from the Bearer header (API clients) or the session cookie (browser).
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = bearerToken(request) ?? sessionToken(request);

    if (!token) {
      throw new UnauthorizedException('Missing token');
    }

    try {
      request.user = await this.jwt.verifyAsync<JwtPayload>(token);
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
  }
}
