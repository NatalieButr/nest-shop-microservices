import type { MessagePropertyHeaders } from 'amqplib';

export interface RetryOptions {
  /** How many times a failed message is retried before it goes to the DLQ. */
  maxRetries: number;
  /** Delay before each retry (TTL of the retry queue). */
  delayMs: number;
}

export const DEFAULT_RETRY_OPTIONS: RetryOptions = { maxRetries: 3, delayMs: 5000 };

export const RETRY_COUNT_HEADER = 'x-retry-count';
export const LAST_ERROR_HEADER = 'x-last-error';

export const retryQueueName = (queue: string) => `${queue}.retry`;
export const deadLetterQueueName = (queue: string) => `${queue}.dlq`;

/**
 * Throw this from a handler when retrying cannot help (malformed payload, broken invariant):
 * the message goes straight to the DLQ instead of wasting retries.
 */
export class NonRetriableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NonRetriableError';
  }
}

export function getRetryCount(headers: MessagePropertyHeaders | undefined): number {
  const value = Number(headers?.[RETRY_COUNT_HEADER] ?? 0);
  return Number.isInteger(value) && value > 0 ? value : 0;
}

export type FailureDecision = { action: 'retry' | 'dead-letter'; retryCount: number };

/** Where a failed message goes next. retryCount is the value to write into the header of the copy. */
export function decideOnFailure(
  headers: MessagePropertyHeaders | undefined,
  error: unknown,
  options: RetryOptions,
): FailureDecision {
  const retryCount = getRetryCount(headers) + 1;
  if (error instanceof NonRetriableError || retryCount > options.maxRetries) {
    return { action: 'dead-letter', retryCount };
  }
  return { action: 'retry', retryCount };
}
