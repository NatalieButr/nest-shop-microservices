import { applyDecorators, UseGuards } from '@nestjs/common';
import { ApiTooManyRequestsResponse } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import { ApiErrorResponse } from '../openapi/api-error.dto';

export const TOO_MANY_ATTEMPTS = 'Too many attempts. Try again later.';

/**
 * Per client IP, per route: AUTH_THROTTLE_LIMIT requests every AUTH_THROTTLE_TTL_MS (ThrottlerModule
 * in AppModule). Slows down password guessing on login and mass sign-ups on register.
 * Counters live in memory: one set per gateway instance.
 */
export const AuthThrottle = () =>
  applyDecorators(
    UseGuards(ThrottlerGuard),
    ApiTooManyRequestsResponse({
      type: ApiErrorResponse,
      description: 'Too many attempts from this address. Retry after the `Retry-After` seconds.',
      headers: { 'Retry-After': { description: 'Seconds to wait', schema: { type: 'integer' } } },
    }),
  );
