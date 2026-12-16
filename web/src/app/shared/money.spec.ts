import { formatMoney, MoneyPipe } from './money';

/** 002-catalog T1 — AC-1.1: prices come in cents and are shown as dollars. */
describe('formatMoney', () => {
  it.each([
    [499, '$4.99'],
    [2500, '$25.00'],
    [100000, '$1,000.00'],
    [149900, '$1,499.00'],
    [0, '$0.00'],
    [1, '$0.01'],
  ])('formats %i cents as %s', (cents, text) => {
    expect(formatMoney(cents)).toBe(text);
  });

  it('rejects a fractional amount: money is integer cents, a float here is a bug upstream', () => {
    expect(() => formatMoney(4.99)).toThrow(RangeError);
  });
});

describe('MoneyPipe', () => {
  it('formats cents in templates', () => {
    expect(new MoneyPipe().transform(4900)).toBe('$49.00');
  });
});
