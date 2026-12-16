import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ProductCategory, ProductView } from '../api/models';
import { CatalogService } from './catalog.service';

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

/** 002-catalog T2 — AC-1.2: loading, error with "Try again", and the catalog shared by the whole app. */
describe('CatalogService', () => {
  let catalog: CatalogService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    catalog = TestBed.inject(CatalogService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /** resource() starts its loader from an effect: run effects, then answer the request. */
  const answer = async (respond: (req: ReturnType<HttpTestingController['expectOne']>) => void) => {
    TestBed.tick();
    const req = http.expectOne('/api/products');
    expect(req.request.method).toBe('GET');
    respond(req);
    // The resource registers a pending task, so the app is stable once the value is in.
    await TestBed.inject(ApplicationRef).whenStable();
  };

  const fail = (req: ReturnType<HttpTestingController['expectOne']>) =>
    req.flush(null, { status: 503, statusText: 'Service Unavailable' });

  it('is loading until the API answers', () => {
    TestBed.tick();

    expect(catalog.status()).toBe('loading');
    expect(catalog.products()).toEqual([]);
    http.expectOne('/api/products');
  });

  it('exposes the products (AC-1.1)', async () => {
    await answer((req) => req.flush(PRODUCTS));

    expect(catalog.status()).toBe('ready');
    expect(catalog.products()).toEqual(PRODUCTS);
  });

  it('reports an error instead of throwing, so the page can show "Try again" (AC-1.2)', async () => {
    await answer(fail);

    expect(catalog.status()).toBe('error');
    expect(catalog.products()).toEqual([]);
  });

  it('loads again on reload() (AC-1.2 "Try again")', async () => {
    await answer(fail);

    catalog.reload();
    expect(catalog.status()).toBe('loading');
    await answer((req) => req.flush(PRODUCTS));

    expect(catalog.status()).toBe('ready');
    expect(catalog.products()).toEqual(PRODUCTS);
  });

  it('loads once for the whole app: the cart reads the same products', async () => {
    await answer((req) => req.flush(PRODUCTS));

    expect(TestBed.inject(CatalogService)).toBe(catalog);
    TestBed.tick();
    http.expectNone('/api/products');
  });

  it('finds a product by id', async () => {
    await answer((req) => req.flush(PRODUCTS));

    expect(catalog.find(PRODUCTS[1].id)).toEqual(PRODUCTS[1]);
    expect(catalog.find('missing')).toBeUndefined();
  });
});
