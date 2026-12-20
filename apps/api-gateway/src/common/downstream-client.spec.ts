import { CORRELATION_ID_HEADER, withCorrelationId } from '@app/common';
import { HttpService } from '@nestjs/axios';
import { AxiosRequestConfig } from 'axios';
import { of } from 'rxjs';
import { DownstreamClient } from './downstream-client';

class TestClient extends DownstreamClient {
  constructor(http: HttpService) {
    super(http, 'http://users:3001', 'Users');
  }

  get(path: string, headers?: Record<string, string>) {
    return this.request<unknown>('GET', path, { headers });
  }
}

describe('DownstreamClient', () => {
  let sent: AxiosRequestConfig[];
  let client: TestClient;

  beforeEach(() => {
    sent = [];
    const http = {
      request: (config: AxiosRequestConfig) => (sent.push(config), of({ data: {} })),
    };
    client = new TestClient(http as unknown as HttpService);
  });

  it('forwards the current correlation id to the service, next to the other headers', async () => {
    await withCorrelationId('req-7', () => client.get('/users/me', { 'x-user-id': 'u1' }));

    expect(sent[0]).toMatchObject({
      method: 'GET',
      url: 'http://users:3001/users/me',
      headers: { 'x-user-id': 'u1', [CORRELATION_ID_HEADER]: 'req-7' },
    });
  });
});
