import { AppLogger } from './app-logger';
import { withCorrelationId } from './correlation';

describe('AppLogger', () => {
  let stdout: jest.SpyInstance;

  beforeEach(() => {
    stdout = jest.spyOn(process.stdout, 'write').mockImplementation(() => true);
  });

  afterEach(() => jest.restoreAllMocks());

  const lastLine = () => String(stdout.mock.calls.at(-1)?.[0]);

  it('json: one object per line with service, context and the correlation id', () => {
    const logger = new AppLogger('payments', 'json');

    withCorrelationId('6f1c2a9e-flow', () => logger.log('Charged 3900', 'PaymentGateway'));

    expect(JSON.parse(lastLine())).toMatchObject({
      level: 'log',
      service: 'payments',
      context: 'PaymentGateway',
      message: 'Charged 3900',
      correlationId: '6f1c2a9e-flow',
    });
  });

  it('json: no correlationId field outside a request or event', () => {
    new AppLogger('payments', 'json').log('Started', 'Bootstrap');

    expect(JSON.parse(lastLine())).not.toHaveProperty('correlationId');
  });

  it('text: the short id after the context', () => {
    const logger = new AppLogger('orders', 'text');

    withCorrelationId('6f1c2a9e-1234', () => logger.log('Order created', 'OrdersService'));

    // eslint-disable-next-line no-control-regex
    const plain = lastLine().replace(/\u001b\[[0-9;]*m/g, '');
    expect(plain).toMatch(/\[orders\].*\[OrdersService\] \(6f1c2a9e\) .*Order created/);
  });
});
