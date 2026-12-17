import { ComponentFixture, TestBed } from '@angular/core/testing';
import { OrderStatus, OrderView } from '../api/models';
import { GIFT_CARD_25, ICON_PACK } from '../../testing/catalog';
import { OrderItems, orderLines } from './order-items';

const UNKNOWN_ID = '10000000-0000-4000-8000-0000000000ff';

const ORDER: OrderView = {
  id: '3f2a91c4-0000-4000-8000-000000000001',
  userId: '7d2c3b4e-1f0a-4e2b-9c1d-2a3b4c5d6e7f',
  status: OrderStatus.PAID,
  // Prices at order time: the gift card cost 2000 then, the catalog says 2500 now.
  items: [
    { productId: ICON_PACK.id, quantity: 2, unitPrice: ICON_PACK.price },
    { productId: GIFT_CARD_25.id, quantity: 1, unitPrice: 2000 },
    { productId: UNKNOWN_ID, quantity: 3, unitPrice: 100 },
  ],
  totalAmount: 2 * ICON_PACK.price + 2000 + 300,
  cancelReason: null,
  createdAt: '2026-12-17T10:00:00.000Z',
};

const find = (id: string) => [ICON_PACK, GIFT_CARD_25].find((p) => p.id === id);

/** 004-checkout T4 — AC-2.2: items, quantities, unit prices and total. */
describe('orderLines', () => {
  it('takes names and categories from the catalog, prices from the order', () => {
    expect(orderLines(ORDER, find)).toEqual([
      {
        productId: ICON_PACK.id,
        name: 'Linea Icon Pack',
        category: ICON_PACK.category,
        quantity: 2,
        unitPrice: 499,
        lineTotal: 998,
      },
      {
        productId: GIFT_CARD_25.id,
        name: 'Gift Card $25',
        category: GIFT_CARD_25.category,
        quantity: 1,
        unitPrice: 2000,
        lineTotal: 2000,
      },
      {
        productId: UNKNOWN_ID,
        name: 'Unknown product',
        category: null,
        quantity: 3,
        unitPrice: 100,
        lineTotal: 300,
      },
    ]);
  });
});

describe('OrderItems', () => {
  let fixture: ComponentFixture<OrderItems>;
  let el: HTMLElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(OrderItems);
    fixture.componentRef.setInput('lines', orderLines(ORDER, find));
    fixture.componentRef.setInput('total', ORDER.totalAmount);
    await fixture.whenStable();
    el = fixture.nativeElement as HTMLElement;
  });

  const rows = () => [...el.querySelectorAll('li')];
  const text = (node: Element | null | undefined) => node?.textContent?.replace(/\s+/g, ' ').trim();

  it('is a list named "Items"', () => {
    expect(el.querySelector('ul')?.getAttribute('aria-label')).toBe('Items');
    expect(rows()).toHaveLength(3);
  });

  it('shows the name, quantity × unit price and the line total of each item', () => {
    expect(text(rows()[0].querySelector('.name'))).toBe('Linea Icon Pack');
    expect(text(rows()[0].querySelector('.qty'))).toBe('2 × $4.99');
    expect(text(rows()[0].querySelector('.line-total'))).toBe('$9.98');
    expect(text(rows()[1].querySelector('.qty'))).toBe('1 × $20.00');
  });

  it('shows an unknown product by name only, with a neutral cover', () => {
    expect(text(rows()[2].querySelector('.name'))).toBe('Unknown product');
    expect(rows()[2].querySelector('.cover--unknown')).not.toBeNull();
  });

  it('shows the order total from the API', () => {
    expect(text(el.querySelector('.total dt'))).toBe('Total');
    expect(text(el.querySelector('.total dd'))).toBe('$32.98');
  });
});
