import type { NextFunction, Request, Response } from 'express';
import {
  CORRELATION_ID_HEADER,
  correlationIdMiddleware,
  currentCorrelationId,
  normalizeCorrelationId,
  withCorrelationId,
} from './correlation';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('correlation id', () => {
  it('is undefined outside a context', () => {
    expect(currentCorrelationId()).toBeUndefined();
  });

  it('follows async work started inside withCorrelationId', async () => {
    const seen = await withCorrelationId('order-flow-1', async () => {
      await new Promise((resolve) => setTimeout(resolve, 1));
      return currentCorrelationId();
    });

    expect(seen).toBe('order-flow-1');
    expect(currentCorrelationId()).toBeUndefined();
  });

  it('starts a new uuid when the id is missing or unsafe', () => {
    expect(withCorrelationId(undefined, currentCorrelationId)).toMatch(UUID);
    expect(withCorrelationId('bad id\nforged log line', currentCorrelationId)).toMatch(UUID);
  });

  it('accepts only short plain ids (they come from clients and go into logs)', () => {
    expect(normalizeCorrelationId('abc-123_x.y')).toBe('abc-123_x.y');
    expect(normalizeCorrelationId('a'.repeat(65))).toBeUndefined();
    expect(normalizeCorrelationId('<script>')).toBeUndefined();
    expect(normalizeCorrelationId(42)).toBeUndefined();
  });

  describe('correlationIdMiddleware', () => {
    const run = (incoming?: string) => {
      const res = { setHeader: jest.fn() };
      let inside: string | undefined;
      const next: NextFunction = () => (inside = currentCorrelationId());
      correlationIdMiddleware(
        { header: () => incoming } as unknown as Request,
        res as unknown as Response,
        next,
      );
      return { inside, echoed: res.setHeader.mock.calls[0] as [string, string] };
    };

    it("keeps the caller's id (the gateway's, forwarded to services) and echoes it", () => {
      const { inside, echoed } = run('from-gateway');

      expect(inside).toBe('from-gateway');
      expect(echoed).toEqual([CORRELATION_ID_HEADER, 'from-gateway']);
    });

    it('starts a new id for a request without one', () => {
      const { inside, echoed } = run();

      expect(inside).toMatch(UUID);
      expect(echoed[1]).toBe(inside);
    });
  });
});
