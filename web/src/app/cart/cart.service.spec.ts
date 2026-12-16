import { TestBed } from '@angular/core/testing';
import { ANGULAR_COURSE, fakeCatalog, GIFT_CARD_25, ICON_PACK } from '../../testing/catalog';
import { CART_STORAGE_KEY, CartService, MAX_QUANTITY } from './cart.service';

/** 002-catalog T5 (add, has, count) and 003-cart T1 (quantities, remove, joined items, prune). */
describe('CartService', () => {
  let cart: CartService;
  let catalog: ReturnType<typeof fakeCatalog>['fake'];

  beforeEach(() => {
    const { fake, provider } = fakeCatalog();
    catalog = fake;
    TestBed.configureTestingModule({ providers: [provider] });
    cart = TestBed.inject(CartService);
  });

  it('starts empty', () => {
    expect(cart.lines()).toEqual([]);
    expect(cart.count()).toBe(0);
    expect(cart.has(ICON_PACK.id)).toBe(false);
  });

  it('adds a product with quantity 1 (002 AC-2.1)', () => {
    cart.add(ICON_PACK.id);

    expect(cart.lines()).toEqual([{ productId: ICON_PACK.id, quantity: 1 }]);
    expect(cart.has(ICON_PACK.id)).toBe(true);
    expect(cart.count()).toBe(1);
  });

  it('does not add the same product twice (002 AC-2.2: the card links to the cart instead)', () => {
    cart.add(ICON_PACK.id);
    cart.add(ICON_PACK.id);

    expect(cart.lines()).toEqual([{ productId: ICON_PACK.id, quantity: 1 }]);
  });

  it('counts items over all lines', () => {
    cart.add(ICON_PACK.id);
    cart.add(GIFT_CARD_25.id);
    cart.setQuantity(GIFT_CARD_25.id, 3);

    expect(cart.count()).toBe(4);
  });

  describe('quantities (003 AC-2.1)', () => {
    beforeEach(() => cart.add(ICON_PACK.id));

    const quantity = () => cart.lines()[0].quantity;

    it('sets a quantity', () => {
      cart.setQuantity(ICON_PACK.id, 4);
      expect(quantity()).toBe(4);
    });

    it(`keeps it within 1–${MAX_QUANTITY}`, () => {
      cart.setQuantity(ICON_PACK.id, MAX_QUANTITY + 5);
      expect(quantity()).toBe(MAX_QUANTITY);

      cart.setQuantity(ICON_PACK.id, 0);
      expect(quantity()).toBe(1);
    });

    it('ignores what is not a whole number', () => {
      cart.setQuantity(ICON_PACK.id, 2.5);
      cart.setQuantity(ICON_PACK.id, Number.NaN);
      expect(quantity()).toBe(1);
    });

    it('ignores a product that is not in the cart', () => {
      cart.setQuantity(GIFT_CARD_25.id, 3);
      expect(cart.lines()).toEqual([{ productId: ICON_PACK.id, quantity: 1 }]);
    });
  });

  it('removes a line (003 AC-2.2)', () => {
    cart.add(ICON_PACK.id);
    cart.add(GIFT_CARD_25.id);

    cart.remove(ICON_PACK.id);

    expect(cart.lines()).toEqual([{ productId: GIFT_CARD_25.id, quantity: 1 }]);
  });

  it('clears everything', () => {
    cart.add(ICON_PACK.id);
    cart.add(GIFT_CARD_25.id);

    cart.clear();

    expect(cart.lines()).toEqual([]);
  });

  describe('items and total from the catalog (003 AC-1.1, AC-1.3)', () => {
    it('joins each line with its product and adds up in cents', () => {
      cart.add(ICON_PACK.id);
      cart.add(ANGULAR_COURSE.id);
      cart.setQuantity(ICON_PACK.id, 10);

      expect(cart.items()).toEqual([
        { product: ICON_PACK, quantity: 10, lineTotal: 4990 },
        { product: ANGULAR_COURSE, quantity: 1, lineTotal: 3900 },
      ]);
      expect(cart.total()).toBe(8890);
    });

    it('uses the current price, not the one at the time of adding', () => {
      cart.add(ICON_PACK.id);
      catalog.products.set([{ ...ICON_PACK, price: 599 }]);

      expect(cart.total()).toBe(599);
    });
  });

  describe('products no longer in the catalog (003 AC-1.3)', () => {
    it('are removed once the catalog is loaded', () => {
      cart.add(ICON_PACK.id);
      cart.add(GIFT_CARD_25.id);

      catalog.products.set([GIFT_CARD_25]);
      TestBed.tick();

      expect(cart.lines()).toEqual([{ productId: GIFT_CARD_25.id, quantity: 1 }]);
    });

    it('are kept while the catalog is loading or failed: an empty list says nothing', () => {
      cart.add(ICON_PACK.id);

      for (const status of ['loading', 'error'] as const) {
        catalog.status.set(status);
        catalog.products.set([]);
        TestBed.tick();
        expect(cart.lines()).toEqual([{ productId: ICON_PACK.id, quantity: 1 }]);
      }
    });
  });

  describe('survives a reload: localStorage (003 AC-3.1)', () => {
    /** A new CartService, as after a page reload. */
    const reload = () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({ providers: [fakeCatalog().provider] });
      return TestBed.inject(CartService);
    };
    const stored = () => JSON.parse(localStorage.getItem(CART_STORAGE_KEY) ?? 'null') as unknown;

    it('saves every change', () => {
      cart.add(ICON_PACK.id);
      cart.setQuantity(ICON_PACK.id, 3);
      TestBed.tick();

      expect(stored()).toEqual([{ productId: ICON_PACK.id, quantity: 3 }]);
    });

    it('restores the saved cart', () => {
      cart.add(ICON_PACK.id);
      cart.add(GIFT_CARD_25.id);
      cart.setQuantity(GIFT_CARD_25.id, 2);
      TestBed.tick();

      expect(reload().lines()).toEqual([
        { productId: ICON_PACK.id, quantity: 1 },
        { productId: GIFT_CARD_25.id, quantity: 2 },
      ]);
    });

    it('starts empty when the saved value is not JSON', () => {
      localStorage.setItem(CART_STORAGE_KEY, '{not json');

      expect(reload().lines()).toEqual([]);
    });

    it('starts empty when the saved value is not a list', () => {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({ productId: ICON_PACK.id }));

      expect(reload().lines()).toEqual([]);
    });

    it('keeps only valid lines: anyone can edit localStorage', () => {
      localStorage.setItem(
        CART_STORAGE_KEY,
        JSON.stringify([
          { productId: ICON_PACK.id, quantity: 2 },
          { productId: ICON_PACK.id, quantity: 5 },
          { productId: GIFT_CARD_25.id, quantity: 0 },
          { productId: GIFT_CARD_25.id, quantity: MAX_QUANTITY + 1 },
          { productId: GIFT_CARD_25.id, quantity: 1.5 },
          { productId: '', quantity: 1 },
          { quantity: 1 },
          null,
          'text',
          { productId: ANGULAR_COURSE.id, quantity: MAX_QUANTITY },
        ]),
      );

      expect(reload().lines()).toEqual([
        { productId: ICON_PACK.id, quantity: 2 },
        { productId: ANGULAR_COURSE.id, quantity: MAX_QUANTITY },
      ]);
    });

    it('still works when the browser blocks storage', () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new DOMException('denied', 'SecurityError');
      });
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('denied', 'SecurityError');
      });

      try {
        const fresh = reload();
        fresh.add(ICON_PACK.id);
        TestBed.tick();

        expect(fresh.lines()).toEqual([{ productId: ICON_PACK.id, quantity: 1 }]);
      } finally {
        vi.restoreAllMocks();
      }
    });
  });
});
