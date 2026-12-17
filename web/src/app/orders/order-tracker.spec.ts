import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { EnvironmentInjector, createEnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { OrderStatus, OrderView } from '../api/models';
import { ICON_PACK } from '../../testing/catalog';
import { OrderTracker, POLL_INTERVAL_MS, POLL_TIMEOUT_MS } from './order-tracker';

const ID = '3f2a91c4-0000-4000-8000-000000000001';
const URL = `/api/orders/${ID}`;

const order = (status: OrderStatus, cancelReason: string | null = null): OrderView => ({
  id: ID,
  userId: '7d2c3b4e-1f0a-4e2b-9c1d-2a3b4c5d6e7f',
  status,
  items: [{ productId: ICON_PACK.id, quantity: 1, unitPrice: ICON_PACK.price }],
  totalAmount: ICON_PACK.price,
  cancelReason,
  createdAt: '2026-12-17T10:00:00.000Z',
});

/** 004-checkout T3 — AC-2.1 (poll every second), AC-2.4 (stop after 30 s), AC-2.5 (not found). */
describe('OrderTracker', () => {
  let tracker: OrderTracker;
  let http: HttpTestingController;
  let injector: EnvironmentInjector;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    // Its own injector, like the order page's: destroying it must stop the polling.
    injector = createEnvironmentInjector([OrderTracker], TestBed.inject(EnvironmentInjector));
    tracker = injector.get(OrderTracker);
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  /** Lets the API client's Promise settle after a response. */
  const settle = () => vi.advanceTimersByTimeAsync(0);

  const answer = async (body: OrderView) => {
    http.expectOne(URL).flush(body);
    await settle();
  };

  const fail = async (status: number) => {
    http.expectOne(URL).flush(null, { status, statusText: 'Error' });
    await settle();
  };

  const nextTick = () => vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS);

  it('loads the order right away', async () => {
    tracker.track(ID);
    expect(tracker.state()).toEqual({ kind: 'loading' });

    await answer(order(OrderStatus.PAID));
    expect(tracker.state()).toEqual({ kind: 'ready', order: order(OrderStatus.PAID) });
  });

  describe('a PENDING order (AC-2.1)', () => {
    it('checks again one second after each answer until the payment result', async () => {
      tracker.track(ID);
      await answer(order(OrderStatus.PENDING));
      expect(tracker.state()).toEqual({ kind: 'ready', order: order(OrderStatus.PENDING) });

      await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS - 1);
      http.expectNone(URL);
      await vi.advanceTimersByTimeAsync(1);
      await answer(order(OrderStatus.PENDING));

      await nextTick();
      await answer(order(OrderStatus.CANCELLED, 'Card declined: amount exceeds limit'));
      expect(tracker.state()).toEqual({
        kind: 'ready',
        order: order(OrderStatus.CANCELLED, 'Card declined: amount exceeds limit'),
      });

      await nextTick();
      http.expectNone(URL);
    });

    it('never has two requests in flight: the next one waits for the answer', async () => {
      tracker.track(ID);
      await vi.advanceTimersByTimeAsync(5 * POLL_INTERVAL_MS);

      expect(http.match(URL)).toHaveLength(1);
    });

    it('keeps polling through a failed check: the next one may work', async () => {
      tracker.track(ID);
      await answer(order(OrderStatus.PENDING));

      await nextTick();
      await fail(503);
      expect(tracker.state()).toEqual({ kind: 'ready', order: order(OrderStatus.PENDING) });

      await nextTick();
      await answer(order(OrderStatus.PAID));
      expect(tracker.state()).toEqual({ kind: 'ready', order: order(OrderStatus.PAID) });
    });
  });

  describe('still PENDING after 30 seconds (AC-2.4)', () => {
    const pollUntilTimeout = async () => {
      tracker.track(ID);
      await answer(order(OrderStatus.PENDING));
      while (!tracker.stillProcessing()) {
        await nextTick();
        await answer(order(OrderStatus.PENDING));
      }
    };

    it('stops polling and says it is still processing', async () => {
      const start = Date.now();
      await pollUntilTimeout();

      expect(Date.now() - start).toBe(POLL_TIMEOUT_MS);
      await vi.advanceTimersByTimeAsync(10 * POLL_INTERVAL_MS);
      http.expectNone(URL);
    });

    it('starts a new round on refresh', async () => {
      await pollUntilTimeout();

      tracker.refresh();
      expect(tracker.stillProcessing()).toBe(false);
      await answer(order(OrderStatus.PENDING));
      await nextTick();
      await answer(order(OrderStatus.PAID));
      expect(tracker.state()).toEqual({ kind: 'ready', order: order(OrderStatus.PAID) });
    });
  });

  describe('not found (AC-2.5)', () => {
    it.each([404, 400])('%i: not found, no more requests', async (status) => {
      tracker.track(ID);
      await fail(status);

      expect(tracker.state()).toEqual({ kind: 'not-found' });
      await nextTick();
      http.expectNone(URL);
    });
  });

  describe('the first load fails', () => {
    it('5xx or network: a load error, no polling; refresh tries again', async () => {
      tracker.track(ID);
      await fail(503);
      expect(tracker.state()).toEqual({ kind: 'error' });
      await nextTick();
      http.expectNone(URL);

      tracker.refresh();
      expect(tracker.state()).toEqual({ kind: 'loading' });
      await answer(order(OrderStatus.PAID));
      expect(tracker.state()).toEqual({ kind: 'ready', order: order(OrderStatus.PAID) });
    });

    it('401: stops; the session-expired interceptor takes the customer to sign in', async () => {
      tracker.track(ID);
      await fail(401);

      await nextTick();
      http.expectNone(URL);
    });
  });

  it('stops when its page is destroyed: no timer left behind', async () => {
    tracker.track(ID);
    await answer(order(OrderStatus.PENDING));

    injector.destroy();
    await nextTick();
    http.expectNone(URL);
  });

  it('ignores the answer of an older round', async () => {
    tracker.track(ID);
    const stale = http.expectOne(URL);
    tracker.refresh();
    const fresh = http.match(URL);

    stale.flush(order(OrderStatus.PENDING));
    await settle();
    fresh.at(-1)!.flush(order(OrderStatus.PAID));
    await settle();
    expect(tracker.state()).toEqual({ kind: 'ready', order: order(OrderStatus.PAID) });

    await nextTick();
    http.expectNone(URL);
  });

  it('is not used before track(): refresh does nothing', () => {
    tracker.refresh();
    http.expectNone(URL);
    expect(tracker.state()).toEqual({ kind: 'loading' });
  });
});
