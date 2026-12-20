import { ConfigService } from '@nestjs/config';

/** A positive integer setting; throws at construction time, so a bad value stops the startup. */
export function readPositiveInt(config: ConfigService, key: string, fallback: number): number {
  const value = Number(config.get(key, fallback));
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${key} must be a positive integer, got "${value}"`);
  }
  return value;
}

/**
 * Address the HTTP server listens on: LISTEN_ADDRESS, or loopback. Services trust x-user-id from the
 * gateway, so outside Docker they must not be reachable from the network; compose sets 0.0.0.0
 * (the ports are not published there).
 */
export function listenHost(config: ConfigService): string {
  return config.get<string>('LISTEN_ADDRESS') || '127.0.0.1';
}
