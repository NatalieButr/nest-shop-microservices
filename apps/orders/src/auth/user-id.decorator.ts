import { USER_ID_HEADER } from '@app/common';
import { createParamDecorator, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { isUUID } from 'class-validator';
import type { Request } from 'express';

/** Reads the user id the gateway forwards after verifying the JWT. */
export const UserId = createParamDecorator((_data: unknown, context: ExecutionContext): string => {
  const userId = context.switchToHttp().getRequest<Request>().header(USER_ID_HEADER);
  if (!userId || !isUUID(userId)) {
    throw new UnauthorizedException('Missing user context');
  }
  return userId;
});
