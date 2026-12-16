import { TestBed } from '@angular/core/testing';
import { CartService } from './cart.service';

const LINEA = 'b1f8c1de-0d8b-4f6e-9a51-6c1f5d1c2a01';
const GIFT = 'b1f8c1de-0d8b-4f6e-9a51-6c1f5d1c2a02';

/** 002-catalog T5 — AC-2.1, AC-2.2. Quantities, remove and persistence come with 003-cart. */
describe('CartService', () => {
  let cart: CartService;

  beforeEach(() => {
    cart = TestBed.inject(CartService);
  });

  it('starts empty', () => {
    expect(cart.lines()).toEqual([]);
    expect(cart.count()).toBe(0);
    expect(cart.has(LINEA)).toBe(false);
  });

  it('adds a product with quantity 1 (AC-2.1)', () => {
    cart.add(LINEA);

    expect(cart.lines()).toEqual([{ productId: LINEA, quantity: 1 }]);
    expect(cart.has(LINEA)).toBe(true);
    expect(cart.count()).toBe(1);
  });

  it('does not add the same product twice (AC-2.2: the card links to the cart instead)', () => {
    cart.add(LINEA);
    cart.add(LINEA);

    expect(cart.lines()).toEqual([{ productId: LINEA, quantity: 1 }]);
  });

  it('counts items over all lines', () => {
    cart.add(LINEA);
    cart.add(GIFT);

    expect(cart.count()).toBe(2);
  });
});
