import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { OrderStatus, OrderView } from '../api/models';
import { GIFT_CARD_25, ICON_PACK } from '../../testing/catalog';
import { itemCount, OrderRow } from './order-row';

const order = (overrides: Partial<OrderView> = {}): OrderView => ({
  id: '3f2a91c4-0000-4000-8000-000000000001',
  userId: '7d2c3b4e-1f0a-4e2b-9c1d-2a3b4c5d6e7f',
  status: OrderStatus.PAID,
  items: [
    { productId: ICON_PACK.id, quantity: 2, unitPrice: ICON_PACK.price },
    { productId: GIFT_CARD_25.id, quantity: 1, unitPrice: GIFT_CARD_25.price },
  ],
  totalAmount: 2 * ICON_PACK.price + GIFT_CARD_25.price,
  cancelReason: null,
  createdAt: '2026-12-17T10:05:00.000Z',
  ...overrides,
});

/** 005-account T2 — AC-1.1 (id, date, items, total, status), AC-1.2 (link to the order). */
describe('itemCount', () => {
  it('counts quantities, like the cart badge', () => {
    expect(itemCount(order())).toBe('3 items');
  });

  it('says "1 item" for one', () => {
    expect(
      itemCount(order({ items: [{ productId: ICON_PACK.id, quantity: 1, unitPrice: 499 }] })),
    ).toBe('1 item');
  });
});

describe('OrderRow', () => {
  let fixture: ComponentFixture<OrderRow>;
  let row: HTMLElement;

  const render = async (value: OrderView) => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    fixture = TestBed.createComponent(OrderRow);
    fixture.componentRef.setInput('order', value);
    row = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  };

  const text = (selector: string) => row.querySelector(selector)?.textContent?.trim();

  it('is one link to the order page (AC-1.2)', async () => {
    await render(order());

    const links = row.querySelectorAll('a');
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute('href')).toBe('/orders/3f2a91c4-0000-4000-8000-000000000001');
  });

  it('shows the short id, the date, the item count and the total (AC-1.1)', async () => {
    await render(order());

    expect(text('.id')).toBe('#3F2A91C4');
    // The text is in the browser's time zone; the attribute is the exact moment.
    expect(row.querySelector('time')?.getAttribute('datetime')).toBe('2026-12-17T10:05:00.000Z');
    expect(text('time')).toMatch(/^Dec 1[78], 2026/);
    expect(text('.count')).toBe('3 items');
    expect(text('.total')).toBe('$34.98');
  });

  it.each([
    [OrderStatus.PENDING, 'Payment in progress'],
    [OrderStatus.PAID, 'Paid'],
    [OrderStatus.CANCELLED, 'Cancelled'],
  ])('shows the %s status as a badge', async (status, label) => {
    await render(order({ status }));

    expect(text('app-status-badge')).toBe(label);
  });

  it('reads as one comma-separated name for a screen reader', async () => {
    await render(order());

    const name = row.querySelector('a')?.textContent?.replace(/\s+/g, ' ').trim();
    expect(name).toMatch(/^Order #3F2A91C4, Dec 1[78], 2026, \d\d:\d\d, 3 items, \$34\.98, Paid$/);
  });
});
