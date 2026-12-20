import { ConfigService } from '@nestjs/config';
import { listenHost } from './read-config';

describe('listenHost', () => {
  const config = (values: Record<string, string>) => new ConfigService(values);

  it('defaults to loopback: services trust x-user-id, keep them off the network', () => {
    expect(listenHost(config({}))).toBe('127.0.0.1');
    expect(listenHost(config({ LISTEN_ADDRESS: '' }))).toBe('127.0.0.1');
  });

  it('uses LISTEN_ADDRESS when set (docker compose: 0.0.0.0)', () => {
    expect(listenHost(config({ LISTEN_ADDRESS: '0.0.0.0' }))).toBe('0.0.0.0');
  });
});
