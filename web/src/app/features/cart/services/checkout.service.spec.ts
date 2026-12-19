import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { OrderStatus, OrderView } from '@api/models';
import { AuthService } from '@core/auth/services/auth.service';
import { CartService } from '@core/cart/cart.service';
import { fakeCatalog, GIFT_CARD_25, ICON_PACK } from '@testing/catalog';
import { CheckoutService } from './checkout.service';

const ORDER: OrderView = {
  id: '3f2a91c4-0000-4000-8000-000000000001',
  userId: '7d2c3b4e-1f0a-4e2b-9c1d-2a3b4c5d6e7f',
  status: OrderStatus.PENDING,
  items: [
    { productId: ICON_PACK.id, quantity: 2, unitPrice: ICON_PACK.price },
    { productId: GIFT_CARD_25.id, quantity: 1, unitPrice: GIFT_CARD_25.price },
  ],
  totalAmount: 2 * ICON_PACK.price + GIFT_CARD_25.price,
  cancelReason: null,
  createdAt: '2026-12-17T10:00:00.000Z',
};

/** 004-checkout T1 — AC-1.1, AC-1.2, AC-1.3, AC-1.4. */
describe('CheckoutService', () => {
  let checkout: CheckoutService;
  let cart: CartService;
  let http: HttpTestingController;
  let router: Router;
  const signedIn = signal(true);
  const catalog = fakeCatalog();

  beforeEach(() => {
    signedIn.set(true);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AuthService, useValue: { isSignedIn: signedIn } },
        catalog.provider,
        CheckoutService,
      ],
    });
    checkout = TestBed.inject(CheckoutService);
    cart = TestBed.inject(CartService);
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);

    cart.add(ICON_PACK.id);
    cart.setQuantity(ICON_PACK.id, 2);
    cart.add(GIFT_CARD_25.id);
  });

  afterEach(() => http.verify());

  const createRequest = () => http.expectOne({ method: 'POST', url: '/api/orders' });

  it('is idle at first', () => {
    expect(checkout.placing()).toBe(false);
    expect(checkout.error()).toBeNull();
  });

  describe('signed out (AC-1.1)', () => {
    beforeEach(() => signedIn.set(false));

    it('sends the customer to sign in and back to the cart, without calling the API', async () => {
      await checkout.placeOrder();

      expect(router.navigate).toHaveBeenCalledWith(['/sign-in'], {
        queryParams: { returnUrl: '/cart' },
      });
      expect(cart.count()).toBe(3);
    });
  });

  describe('signed in (AC-1.2)', () => {
    it('posts the cart lines: ids and quantities only, never prices', () => {
      void checkout.placeOrder();

      expect(createRequest().request.body).toEqual({
        items: [
          { productId: ICON_PACK.id, quantity: 2 },
          { productId: GIFT_CARD_25.id, quantity: 1 },
        ],
      });
    });

    it('goes to the order page and empties the cart once the order is created', async () => {
      const done = checkout.placeOrder();
      createRequest().flush(ORDER, { status: 201, statusText: 'Created' });
      await done;

      expect(router.navigate).toHaveBeenCalledWith(['/orders', ORDER.id]);
      expect(cart.lines()).toEqual([]);
      expect(checkout.placing()).toBe(false);
      expect(checkout.error()).toBeNull();
    });

    it('does nothing for an empty cart', async () => {
      cart.clear();
      await checkout.placeOrder();

      http.expectNone('/api/orders');
      expect(router.navigate).not.toHaveBeenCalled();
    });
  });

  describe('while the order is being created (AC-1.3)', () => {
    it('is placing until the API answers', async () => {
      const done = checkout.placeOrder();
      expect(checkout.placing()).toBe(true);

      createRequest().flush(ORDER, { status: 201, statusText: 'Created' });
      await done;
      expect(checkout.placing()).toBe(false);
    });

    it('ignores a second call: one order, not two', async () => {
      const first = checkout.placeOrder();
      const second = checkout.placeOrder();

      createRequest().flush(ORDER, { status: 201, statusText: 'Created' });
      await Promise.all([first, second]);
      expect(router.navigate).toHaveBeenCalledTimes(1);
    });
  });

  describe('when the order is not created', () => {
    it('400: products unavailable, the catalog is reloaded, the cart kept (AC-1.4)', async () => {
      const reload = vi.spyOn(catalog.fake, 'reload');
      const done = checkout.placeOrder();
      createRequest().flush(
        { statusCode: 400, message: `Unknown product: ${ICON_PACK.id}`, error: 'Bad Request' },
        { status: 400, statusText: 'Bad Request' },
      );
      await done;

      expect(checkout.error()).toBe('unavailable');
      expect(reload).toHaveBeenCalledOnce();
      expect(cart.count()).toBe(3);
      expect(checkout.placing()).toBe(false);
      expect(router.navigate).not.toHaveBeenCalled();
    });

    it('5xx: a generic error, the cart kept', async () => {
      const done = checkout.placeOrder();
      createRequest().flush(null, { status: 503, statusText: 'Service Unavailable' });
      await done;

      expect(checkout.error()).toBe('failed');
      expect(cart.count()).toBe(3);
      expect(checkout.placing()).toBe(false);
    });

    it('network error: the same generic error', async () => {
      const done = checkout.placeOrder();
      createRequest().error(new ProgressEvent('error'));
      await done;

      expect(checkout.error()).toBe('failed');
    });

    it('401: no message here, the session-expired interceptor takes the customer to sign in', async () => {
      const done = checkout.placeOrder();
      createRequest().flush(null, { status: 401, statusText: 'Unauthorized' });
      await done;

      expect(checkout.error()).toBeNull();
      expect(cart.count()).toBe(3);
    });

    it('clears the previous error when the customer tries again', async () => {
      const failed = checkout.placeOrder();
      createRequest().flush(null, { status: 503, statusText: 'Service Unavailable' });
      await failed;

      const retry = checkout.placeOrder();
      expect(checkout.error()).toBeNull();
      createRequest().flush(ORDER, { status: 201, statusText: 'Created' });
      await retry;
    });
  });
});
