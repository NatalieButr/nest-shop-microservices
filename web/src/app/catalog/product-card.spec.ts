import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ProductCategory, ProductView } from '../api/models';
import { ProductCard } from './product-card';

const PRODUCT: ProductView = {
  id: 'b1f8c1de-0d8b-4f6e-9a51-6c1f5d1c2a01',
  name: 'Linea Icon Pack',
  category: ProductCategory.LICENSE,
  description: '1,200 line icons in SVG, personal licence',
  price: 499,
};

/** 002-catalog T3 — AC-1.1 (card content), AC-2.2 (in cart). */
describe('ProductCard', () => {
  let fixture: ComponentFixture<ProductCard>;
  let card: HTMLElement;

  const render = async (inCart = false) => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    fixture = TestBed.createComponent(ProductCard);
    fixture.componentRef.setInput('product', PRODUCT);
    fixture.componentRef.setInput('inCart', inCart);
    await fixture.whenStable();
    card = fixture.nativeElement as HTMLElement;
  };

  const addButton = () =>
    [...card.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Add to cart');

  it('shows category, name, description and the price in dollars (AC-1.1)', async () => {
    await render();

    expect(card.querySelector('app-category-chip')?.textContent).toContain('License');
    expect(card.querySelector('h2')?.textContent?.trim()).toBe('Linea Icon Pack');
    expect(card.textContent).toContain('1,200 line icons in SVG, personal licence');
    expect(card.textContent).toContain('$4.99');
  });

  it('is an article named by the product, so screen readers can jump between products', async () => {
    await render();

    const article = card.querySelector('article')!;
    const nameId = article.getAttribute('aria-labelledby');
    expect(card.querySelector(`#${nameId}`)?.textContent?.trim()).toBe('Linea Icon Pack');
  });

  it('asks to add the product to the cart', async () => {
    await render();
    const add = vi.fn();
    fixture.componentInstance.add.subscribe(add);

    addButton()!.click();

    expect(add).toHaveBeenCalledTimes(1);
  });

  it('tells which product the button adds (eight "Add to cart" buttons on one page)', async () => {
    await render();

    const describedBy = addButton()!.getAttribute('aria-describedby');
    expect(card.querySelector(`#${describedBy}`)?.textContent?.trim()).toBe('Linea Icon Pack');
  });

  it('links to the cart instead of adding again when the product is in it (AC-2.2)', async () => {
    await render(true);

    expect(addButton()).toBeUndefined();
    const link = [...card.querySelectorAll('a')].find((a) => a.textContent?.includes('In cart'));
    expect(link?.getAttribute('href')).toBe('/cart');
  });
});
