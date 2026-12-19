import { ConfigService } from '@nestjs/config';

/** A positive integer setting; throws at construction time, so a bad value stops the startup. */
export function readPositiveInt(config: ConfigService, key: string, fallback: number): number {
  const value = Number(config.get(key, fallback));
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${key} must be a positive integer, got "${value}"`);
  }
  return value;
}
