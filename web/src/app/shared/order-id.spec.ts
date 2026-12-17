import { shortOrderId } from './order-id';

/** 004-checkout T4 — order ids are shown short, like in the design (#3F2A91C4). */
describe('shortOrderId', () => {
  it('takes the first 8 hex digits, upper case, with a #', () => {
    expect(shortOrderId('3f2a91c4-0000-4000-8000-000000000001')).toBe('#3F2A91C4');
  });

  it('skips dashes when the first group is shorter', () => {
    expect(shortOrderId('3f2a-91c4ab-0000')).toBe('#3F2A91C4');
  });
});
