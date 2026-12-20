import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { OrderPage, OrderStatus, OrderView } from '@api/models';
import { ICON_PACK } from '@testing/catalog';
import { OrdersPage } from './orders.page';

const order = (n: number, status: OrderStatus): OrderView => ({
  id: `${n}0000000-0000-4000-8000-00000000000${n}`,
  userId: '7d2c3b4e-1f0a-4e2b-9c1d-2a3b4c5d6e7f',
  status,
  items: [{ productId: ICON_PACK.id, quantity: n, unitPrice: ICON_PACK.price }],
  totalAmount: n * ICON_PACK.price,
  cancelReason: null,
  createdAt: `2026-12-1${n}T10:00:00.000Z`,
});

/** 005-account T3 — AC-1.1 (list in API order), AC-1.3 (empty), AC-1.4 (loading, error + Try again). */
describe('OrdersPage', () => {
  let fixture: ComponentFixture<OrdersPage>;
  let page: HTMLElement;
  let http: HttpTestingController;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(OrdersPage);
    page = fixture.nativeElement as HTMLElement;
    // Renders and starts the resource; the request stays open until a test answers it.
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  const answer = async (items: OrderView[], nextCursor: string | null = null) => {
    http.expectOne('/api/orders').flush({ items, nextCursor } satisfies OrderPage);
    await fixture.whenStable();
  };

  const fail = async (status: number) => {
    http.expectOne('/api/orders').flush(null, { status, statusText: 'Error' });
    await fixture.whenStable();
  };

  const rows = () => page.querySelectorAll('ul[aria-label="Orders"] app-order-row');
  const button = (name: string) =>
    [...page.querySelectorAll('button')].find((b) => b.textContent?.trim() === name);

  it('has the page heading', async () => {
    await answer([]);

    expect(page.querySelector('h1')?.textContent?.trim()).toBe('My orders');
  });

  describe('loading (AC-1.4)', () => {
    it('shows a placeholder and says it is loading', () => {
      expect(page.querySelector('[aria-busy="true"]')).not.toBeNull();
      expect(page.querySelector('.visually-hidden[role="status"]')?.textContent?.trim()).toBe(
        'Loading your orders',
      );
      expect(rows()).toHaveLength(0);
      http.expectOne('/api/orders');
    });
  });

  describe('with orders (AC-1.1)', () => {
    beforeEach(() =>
      answer([
        order(3, OrderStatus.PENDING),
        order(2, OrderStatus.PAID),
        order(1, OrderStatus.CANCELLED),
      ]),
    );

    it('lists them in the order the API gives (newest first is the API’s job); one page, no "Show more"', () => {
      expect(button('Show more')).toBeUndefined();
      expect([...rows()].map((row) => row.querySelector('.id')?.textContent?.trim())).toEqual([
        '#30000000',
        '#20000000',
        '#10000000',
      ]);
    });

    it('shows each status', () => {
      expect(
        [...rows()].map((row) => row.querySelector('app-status-badge')?.textContent?.trim()),
      ).toEqual(['Payment in progress', 'Paid', 'Cancelled']);
    });

    it('drops the placeholder and the loading message', () => {
      expect(page.querySelector('[aria-busy="true"]')).toBeNull();
      expect(page.querySelector('.visually-hidden[role="status"]')?.textContent?.trim()).toBe('');
    });
  });

  describe('more than one page (AC-1.6)', () => {
    const more = (cursor: string) => http.expectOne(`/api/orders?cursor=${cursor}`);

    beforeEach(() =>
      answer(
        [order(3, OrderStatus.PAID), order(2, OrderStatus.PAID)],
        order(2, OrderStatus.PAID).id,
      ),
    );

    it('"Show more" appends the next page below and disappears on the last one', async () => {
      button('Show more')?.click();
      more(order(2, OrderStatus.PAID).id).flush({
        items: [order(1, OrderStatus.CANCELLED)],
        nextCursor: null,
      } satisfies OrderPage);
      await fixture.whenStable();

      expect([...rows()].map((row) => row.querySelector('.id')?.textContent?.trim())).toEqual([
        '#30000000',
        '#20000000',
        '#10000000',
      ]);
      expect(button('Show more')).toBeUndefined();
    });

    it('keeps the loaded orders when the next page fails, and "Show more" tries again', async () => {
      button('Show more')?.click();
      more(order(2, OrderStatus.PAID).id).flush(null, { status: 503, statusText: 'Error' });
      await fixture.whenStable();

      expect(rows()).toHaveLength(2);
      expect(page.querySelector('[role="alert"]')?.textContent?.trim()).toBe(
        'Could not load more orders.',
      );

      button('Show more')?.click();
      more(order(2, OrderStatus.PAID).id).flush({
        items: [],
        nextCursor: null,
      } satisfies OrderPage);
      await fixture.whenStable();
      expect(page.querySelector('[role="alert"]')).toBeNull();
    });
  });

  describe('no orders (AC-1.3)', () => {
    beforeEach(() => answer([]));

    it('says "No orders yet" with a link to the catalog', () => {
      expect(page.querySelector('app-empty-state h2')?.textContent?.trim()).toBe('No orders yet');
      const link = [...page.querySelectorAll('a')].find(
        (a) => a.textContent?.trim() === 'Browse the catalog',
      );
      expect(link?.getAttribute('href')).toBe('/');
      expect(rows()).toHaveLength(0);
    });
  });

  describe('load error (AC-1.4)', () => {
    beforeEach(() => fail(503));

    it('shows "Could not load orders"', () => {
      expect(page.querySelector('app-load-error h2')?.textContent?.trim()).toBe(
        'Could not load orders',
      );
    });

    it('"Try again" loads the list again', async () => {
      button('Try again')?.click();
      fixture.detectChanges();
      await answer([order(1, OrderStatus.PAID)]);

      expect(page.querySelector('app-load-error')).toBeNull();
      expect(rows()).toHaveLength(1);
    });
  });

  it('keeps the placeholder on 401: the session interceptor sends the user to sign in', async () => {
    await fail(401);

    expect(page.querySelector('app-load-error')).toBeNull();
    expect(page.querySelector('[aria-busy="true"]')).not.toBeNull();
  });
});
