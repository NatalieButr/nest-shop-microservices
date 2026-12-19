import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ProductCategory, ProductView } from '@api/models';
import { CartService } from '@core/cart/cart.service';
import { CatalogPage } from './catalog.page';
import { CatalogService, CatalogStatus } from '@core/catalog/catalog.service';

const PRODUCTS: ProductView[] = [
  {
    id: 'b1f8c1de-0d8b-4f6e-9a51-6c1f5d1c2a01',
    name: 'Linea Icon Pack',
    category: ProductCategory.LICENSE,
    description: '1,200 line icons in SVG, personal licence',
    price: 499,
  },
  {
    id: 'b1f8c1de-0d8b-4f6e-9a51-6c1f5d1c2a02',
    name: 'Gift Card $25',
    category: ProductCategory.GIFT_CARD,
    description: 'Store credit, delivered by email',
    price: 2500,
  },
];

/** 002-catalog T4 — AC-1.1 (list), AC-1.2 (loading, error + "Try again"). */
describe('CatalogPage', () => {
  let fixture: ComponentFixture<CatalogPage>;
  let page: HTMLElement;
  const status = signal<CatalogStatus>('loading');
  const products = signal<ProductView[]>([]);
  const catalog = { status, products, reload: vi.fn() };

  beforeEach(async () => {
    status.set('loading');
    products.set([]);
    catalog.reload.mockClear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: CatalogService, useValue: catalog }],
    });
    fixture = TestBed.createComponent(CatalogPage);
    page = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  const show = async (next: CatalogStatus, items: ProductView[] = []) => {
    status.set(next);
    products.set(items);
    await fixture.whenStable();
  };

  const list = () => page.querySelector('[role=list]');

  it('has the page heading', () => {
    expect(page.querySelector('h1')?.textContent?.trim()).toBe('Digital goods, delivered');
  });

  it('shows placeholder cards and tells screen readers it is loading (AC-1.2)', () => {
    expect(page.querySelectorAll('app-product-card-skeleton')).toHaveLength(6);
    expect(list()?.getAttribute('aria-busy')).toBe('true');
    expect(page.querySelector('[role=status]')?.textContent?.trim()).toBe('Loading products');
  });

  it('shows every product as a card in a list (AC-1.1)', async () => {
    await show('ready', PRODUCTS);

    const cards = [...page.querySelectorAll('app-product-card')];
    expect(cards.map((c) => c.querySelector('h2')?.textContent?.trim())).toEqual([
      'Linea Icon Pack',
      'Gift Card $25',
    ]);
    expect(list()?.querySelectorAll('li')).toHaveLength(2);
    expect(list()?.hasAttribute('aria-busy')).toBe(false);
    expect(page.querySelector('app-product-card-skeleton')).toBeNull();
  });

  it('shows an error with "Try again" that loads the products again (AC-1.2)', async () => {
    await show('error');

    expect(page.textContent).toContain('Could not load products');
    expect(page.textContent).toContain('Check your connection and try again.');
    expect(list()).toBeNull();

    const retry = [...page.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Try again',
    );
    retry!.click();
    expect(catalog.reload).toHaveBeenCalledTimes(1);
  });

  it('adds a product to the cart, and its card then links to the cart (AC-2.1, AC-2.2)', async () => {
    await show('ready', PRODUCTS);
    const [linea, gift] = page.querySelectorAll('app-product-card');

    [...linea.querySelectorAll('button')]
      .find((b) => b.textContent?.trim() === 'Add to cart')!
      .click();
    await fixture.whenStable();

    expect(TestBed.inject(CartService).has(PRODUCTS[0].id)).toBe(true);
    expect(linea.querySelector('a[href="/cart"]')?.textContent).toContain('In cart');
    expect(gift.querySelector('a[href="/cart"]')).toBeNull();
  });
});
