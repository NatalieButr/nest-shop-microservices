import { AsyncLocalStorage } from 'async_hooks';
import { randomUUID } from 'crypto';
import type { NextFunction, Request, Response } from 'express';

/**
 * One id for everything one user action causes: the HTTP request through the gateway, the calls to
 * services, the events they publish (AMQP correlationId) and the handlers of those events.
 * Every log line carries it (AppLogger), so `grep <id>` shows the whole saga across services.
 */
export const CORRELATION_ID_HEADER = 'x-correlation-id';

const storage = new AsyncLocalStorage<{ correlationId: string }>();

/** Accept only short, plain ids: the value comes from clients and ends up in logs. */
export function normalizeCorrelationId(value: unknown): string | undefined {
  return typeof value === 'string' && /^[\w.-]{1,64}$/.test(value) ? value : undefined;
}

export function currentCorrelationId(): string | undefined {
  return storage.getStore()?.correlationId;
}

/** Runs `work` with the given id (a new one when it is missing or invalid) as the current one. */
export function withCorrelationId<T>(id: unknown, work: () => T): T {
  return storage.run({ correlationId: normalizeCorrelationId(id) ?? randomUUID() }, work);
}

/** Express middleware: takes X-Correlation-Id from the request or starts a new one, echoes it back. */
export function correlationIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  withCorrelationId(req.header(CORRELATION_ID_HEADER), () => {
    res.setHeader(CORRELATION_ID_HEADER, currentCorrelationId()!);
    next();
  });
}
