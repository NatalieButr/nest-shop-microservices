import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { OrderStatus, OrderView } from '@api/models';
import { fakeCatalog, GIFT_CARD_25, ICON_PACK } from '@testing/catalog';
import { OrderPage } from './order.page';
import { OrderState, OrderTracker } from '../../state/order-tracker';

const ID = '3f2a91c4-0000-4000-8000-000000000001';

const order = (status: OrderStatus, cancelReason: string | null = null): OrderView => ({
  id: ID,
  userId: '7d2c3b4e-1f0a-4e2b-9c1d-2a3b4c5d6e7f',
  status,
  items: [
    { productId: ICON_PACK.id, quantity: 2, unitPrice: ICON_PACK.price },
    { productId: GIFT_CARD_25.id, quantity: 1, unitPrice: GIFT_CARD_25.price },
  ],
  totalAmount: 2 * ICON_PACK.price + GIFT_CARD_25.price,
  cancelReason,
  createdAt: '2026-12-17T10:05:00.000Z',
});

/** 004-checkout T5 — AC-2.1 … AC-2.5 on the page; polling itself is covered by OrderTracker's spec. */
describe('OrderPage', () => {
  let fixture: ComponentFixture<OrderPage>;
  let page: HTMLElement;
  let catalog: ReturnType<typeof fakeCatalog>['fake'];
  const state = signal<OrderState>({ kind: 'loading' });
  const stillProcessing = signal(false);
  const tracker = { state, stillProcessing, track: vi.fn(), refresh: vi.fn() };

  beforeEach(() => {
    state.set({ kind: 'loading' });
    stillProcessing.set(false);
    tracker.track.mockReset();
    tracker.refresh.mockReset();
    const fake = fakeCatalog();
    catalog = fake.fake;
    TestBed.configureTestingModule({ providers: [provideRouter([]), fake.provider] });
    // The page provides its own tracker: replace that one, not a root one.
    TestBed.overrideComponent(OrderPage, {
      set: { providers: [{ provide: OrderTracker, useValue: tracker }] },
    });
  });

  const render = async (initial?: OrderState) => {
    if (initial) state.set(initial);
    fixture = TestBed.createComponent(OrderPage);
    fixture.componentRef.setInput('id', ID);
    page = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  };

  const update = async (next: OrderState) => {
    state.set(next);
    await fixture.whenStable();
  };

  const h1 = () => page.querySelector('h1');
  const text = (selector: string) => page.querySelector(selector)?.textContent?.trim();
  const button = (name: string) =>
    [...page.querySelectorAll('button')].find((b) => b.textContent?.trim() === name);

  it('tracks the order from the route id', async () => {
    await render();

    expect(tracker.track).toHaveBeenCalledExactlyOnceWith(ID);
  });

  it('tracks the new order when the id changes', async () => {
    await render();
    fixture.componentRef.setInput('id', 'another-id');
    await fixture.whenStable();

    expect(tracker.track).toHaveBeenLastCalledWith('another-id');
  });

  it('moves focus to the heading, so the new page is announced', async () => {
    await render();

    expect(document.activeElement).toBe(h1());
  });

  describe('loading', () => {
    it('shows a placeholder and says it is loading', async () => {
      await render();

      expect(h1()?.textContent?.trim()).toBe('Order');
      expect(page.querySelector('[aria-busy="true"]')).not.toBeNull();
      expect(text('.visually-hidden[role="status"]')).toBe('Loading the order');
    });

    it('waits for the catalog: product names come from it', async () => {
      catalog.status.set('loading');
      await render({ kind: 'ready', order: order(OrderStatus.PAID) });

      expect(page.querySelector('[aria-busy="true"]')).not.toBeNull();
      expect(page.querySelector('app-order-items')).toBeNull();
    });
  });

  describe('pending (AC-2.1)', () => {
    beforeEach(() => render({ kind: 'ready', order: order(OrderStatus.PENDING) }));

    it('shows the short id, the date and "Payment in progress"', () => {
      expect(h1()?.textContent?.trim()).toBe('Order #3F2A91C4');
      expect(page.querySelector('time')?.getAttribute('datetime')).toBe('2026-12-17T10:05:00.000Z');
      expect(text('[role="status"] app-status-badge')).toBe('Payment in progress');
      expect(
        page.querySelector('app-order-timeline li[aria-current="step"]')?.textContent,
      ).toContain('Payment in progress');
    });

    it('announces the new status in place when the payment result arrives', async () => {
      const region = page.querySelector('[role="status"]:has(app-status-badge)');

      await update({ kind: 'ready', order: order(OrderStatus.PAID) });

      expect(page.querySelector('[role="status"]:has(app-status-badge)')).toBe(region);
      expect(region?.textContent?.trim()).toBe('Paid');
    });

    it('does not show a cancel reason or "Still processing"', () => {
      expect(page.querySelector('app-alert')).toBeNull();
    });
  });

  describe('paid (AC-2.2)', () => {
    beforeEach(() => render({ kind: 'ready', order: order(OrderStatus.PAID) }));

    it('shows "Paid"', () => {
      expect(text('app-status-badge')).toBe('Paid');
      expect(page.querySelector('app-status-badge')?.classList).toContain('status-badge--success');
    });

    it('lists items with names from the catalog, quantities, unit prices and the total', () => {
      const rows = [...page.querySelectorAll('app-order-items li')].map((li) => [
        li.querySelector('.name')?.textContent?.trim(),
        li.querySelector('.qty')?.textContent?.trim(),
        li.querySelector('.line-total')?.textContent?.trim(),
      ]);
      expect(rows).toEqual([
        ['Linea Icon Pack', '2 × $4.99', '$9.98'],
        ['Gift Card $25', '1 × $25.00', '$25.00'],
      ]);
      expect(text('app-order-items .total dd')).toBe('$34.98');
    });
  });

  describe('cancelled (AC-2.3)', () => {
    it('shows "Cancelled" and the reason from the API', async () => {
      await render({
        kind: 'ready',
        order: order(OrderStatus.CANCELLED, 'Card declined: amount exceeds limit'),
      });

      expect(text('app-status-badge')).toBe('Cancelled');
      expect(page.querySelector('app-status-badge')?.classList).toContain('status-badge--danger');
      const alert = page.querySelector('app-alert');
      expect(alert?.getAttribute('role')).toBe('alert');
      expect(alert?.textContent).toContain('Card declined: amount exceeds limit');
      expect(page.querySelector('app-order-items')).not.toBeNull();
    });

    it('still explains the cancellation without a reason', async () => {
      await render({ kind: 'ready', order: order(OrderStatus.CANCELLED) });

      expect(text('app-alert strong')).toBe('The payment did not go through');
      expect(page.querySelector('app-alert .reason')).toBeNull();
    });
  });

  describe('still processing (AC-2.4)', () => {
    beforeEach(async () => {
      await render({ kind: 'ready', order: order(OrderStatus.PENDING) });
      stillProcessing.set(true);
      await fixture.whenStable();
    });

    it('says to check again later, with a Refresh button', () => {
      expect(page.querySelector('app-alert')?.textContent).toContain(
        'Still processing. Check again later.',
      );
      expect(text('app-status-badge')).toBe('Payment in progress');
    });

    it('Refresh asks the tracker for a new round', () => {
      button('Refresh')?.click();

      expect(tracker.refresh).toHaveBeenCalledOnce();
    });
  });

  describe('not found (AC-2.5)', () => {
    beforeEach(() => render({ kind: 'not-found' }));

    it('says "Order not found" in the heading', () => {
      expect(h1()?.textContent?.trim()).toBe('Order not found');
      expect(page.querySelector('app-order-items')).toBeNull();
      expect(page.querySelector('app-status-badge')).toBeNull();
    });

    it('offers a way back to the catalog', () => {
      const link = [...page.querySelectorAll('a')].find(
        (a) => a.textContent?.trim() === 'Browse the catalog',
      );
      expect(link?.getAttribute('href')).toBe('/');
    });
  });

  describe('load error', () => {
    beforeEach(() => render({ kind: 'error' }));

    it('shows the error with "Try again"', () => {
      expect(text('app-load-error h2')).toBe('Could not load the order');
    });

    it('"Try again" asks the tracker for a new round', () => {
      button('Try again')?.click();

      expect(tracker.refresh).toHaveBeenCalledOnce();
    });
  });
});
