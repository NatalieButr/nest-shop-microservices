import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ICON_PACK } from '@testing/catalog';
import { CartItem } from '@core/cart/cart.service';
import { CartLineItem } from './cart-line-item';

/** 003-cart T3 — AC-1.1 (line content), AC-2.1 (quantity), AC-2.2 (remove). */
describe('CartLineItem', () => {
  let fixture: ComponentFixture<CartLineItem>;
  let el: HTMLElement;

  const render = async (quantity: number) => {
    const item: CartItem = { product: ICON_PACK, quantity, lineTotal: ICON_PACK.price * quantity };
    fixture = TestBed.createComponent(CartLineItem);
    fixture.componentRef.setInput('item', item);
    await fixture.whenStable();
    el = fixture.nativeElement as HTMLElement;
  };

  it('shows name, category, unit price, quantity and line total (AC-1.1)', async () => {
    await render(3);

    expect(el.querySelector('h2')?.textContent?.trim()).toBe('Linea Icon Pack');
    expect(el.textContent).toContain('License · $4.99 each');
    expect(el.querySelector('output')?.textContent?.trim()).toBe('3');
    expect(el.querySelector('.total')?.textContent?.trim()).toBe('$14.97');
  });

  it('names the stepper and the remove button after the product (several lines on one page)', async () => {
    await render(3);

    expect(el.querySelector('app-quantity-stepper')?.getAttribute('aria-label')).toBe(
      'Quantity, Linea Icon Pack',
    );
    expect(el.querySelector('button.remove')?.getAttribute('aria-label')).toBe(
      'Remove Linea Icon Pack',
    );
  });

  it('says why + stops at 10 (design: quantity at max)', async () => {
    await render(3);
    expect(el.textContent).not.toContain('Max 10 per product');

    await render(10);
    expect(el.textContent).toContain('Max 10 per product');
  });

  it('asks for a new quantity (AC-2.1)', async () => {
    await render(3);
    const change = vi.fn();
    fixture.componentInstance.quantityChange.subscribe(change);

    el.querySelector<HTMLButtonElement>('button[aria-label="Increase quantity"]')!.click();

    expect(change).toHaveBeenCalledWith(4);
  });

  it('asks to be removed (AC-2.2)', async () => {
    await render(3);
    const remove = vi.fn();
    fixture.componentInstance.remove.subscribe(remove);

    el.querySelector<HTMLButtonElement>('button.remove')!.click();

    expect(remove).toHaveBeenCalledTimes(1);
  });
});
