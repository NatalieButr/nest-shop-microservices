import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ANGULAR_COURSE, fakeCatalog, GIFT_CARD_25, ICON_PACK } from '../../testing/catalog';
import { AuthService } from '../auth/auth.service';
import { CartPage } from './cart.page';
import { CartService } from './cart.service';

/** 003-cart T4 — AC-1.1 (lines + total), AC-1.2 (empty), AC-2.1, AC-2.2; catalog loading / error. */
describe('CartPage', () => {
  let fixture: ComponentFixture<CartPage>;
  let page: HTMLElement;
  let cart: CartService;
  let catalog: ReturnType<typeof fakeCatalog>['fake'];
  const isSignedIn = signal(false);

  beforeEach(() => {
    isSignedIn.set(false);
    const fake = fakeCatalog();
    catalog = fake.fake;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        fake.provider,
        { provide: AuthService, useValue: { isSignedIn } },
      ],
    });
    cart = TestBed.inject(CartService);
  });

  const render = async () => {
    fixture = TestBed.createComponent(CartPage);
    page = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  };

  const fill = () => {
    cart.add(ICON_PACK.id);
    cart.add(ANGULAR_COURSE.id);
    cart.add(GIFT_CARD_25.id);
    cart.setQuantity(ICON_PACK.id, 10);
    cart.setQuantity(GIFT_CARD_25.id, 2);
  };

  const lines = () => page.querySelectorAll('app-cart-line-item');
  const summary = () => page.querySelector('app-order-summary');
  const summaryValue = (label: string) =>
    [...page.querySelectorAll('app-order-summary dt')]
      .find((dt) => dt.textContent?.trim() === label)
      ?.nextElementSibling?.textContent?.trim();
  const link = (name: string) =>
    [...page.querySelectorAll('a')].find((a) => a.textContent?.trim() === name);
  const lineButton = (product: string, name: string) =>
    [...lines()]
      .find((line) => line.querySelector('h2')?.textContent?.trim() === product)
      ?.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`);

  it('has the page heading', async () => {
    await render();

    expect(page.querySelector('h1')?.textContent?.trim()).toBe('Your cart');
  });

  describe('with products (AC-1.1)', () => {
    beforeEach(async () => {
      fill();
      await render();
    });

    it('lists every line in the order they were added', () => {
      expect([...lines()].map((line) => line.querySelector('h2')?.textContent?.trim())).toEqual([
        'Linea Icon Pack',
        'Angular from Zero to Signals',
        'Gift Card $25',
      ]);
      expect(page.querySelector('ul')?.getAttribute('aria-label')).toBe('Cart items');
    });

    it('shows the number of items and the total', () => {
      expect(summaryValue('Items')).toBe('13');
      expect(summaryValue('Total')).toBe('$138.90');
    });

    it('leads back to the catalog', () => {
      expect(link('← Continue shopping')?.getAttribute('href')).toBe('/');
    });

    it('changes a quantity and the totals at once (AC-2.1)', async () => {
      lineButton('Angular from Zero to Signals', 'Increase quantity')!.click();
      await fixture.whenStable();

      expect(cart.lines()[1].quantity).toBe(2);
      expect(summaryValue('Items')).toBe('14');
      expect(summaryValue('Total')).toBe('$177.90');
    });

    it('removes a line and updates the totals (AC-2.2)', async () => {
      lineButton('Linea Icon Pack', 'Remove Linea Icon Pack')!.click();
      await fixture.whenStable();

      expect(lines()).toHaveLength(2);
      expect(summaryValue('Items')).toBe('3');
      expect(summaryValue('Total')).toBe('$89.00');
    });

    it('moves focus to the heading after a removal: the focused button is gone', async () => {
      lineButton('Linea Icon Pack', 'Remove Linea Icon Pack')!.click();
      await fixture.whenStable();

      expect(document.activeElement).toBe(page.querySelector('h1'));
    });

    it('shows the empty state once the last line is removed (AC-1.2)', async () => {
      for (const product of [ICON_PACK, ANGULAR_COURSE, GIFT_CARD_25]) {
        lineButton(product.name, `Remove ${product.name}`)!.click();
        await fixture.whenStable();
      }

      expect(page.querySelector('app-empty-state h2')?.textContent?.trim()).toBe(
        'Your cart is empty',
      );
    });
  });

  it('tells a signed-out visitor they will sign in before paying; not a signed-in one', async () => {
    fill();
    await render();
    expect(summary()?.textContent).toContain("You'll sign in before paying");

    isSignedIn.set(true);
    await fixture.whenStable();
    expect(summary()?.textContent).not.toContain("You'll sign in before paying");
  });

  it('shows the empty state with a link to the catalog when the cart is empty (AC-1.2)', async () => {
    await render();

    expect(page.querySelector('app-empty-state h2')?.textContent?.trim()).toBe(
      'Your cart is empty',
    );
    expect(page.textContent).toContain('Pick a course, a ticket or a gift card in the catalog.');
    expect(link('Browse the catalog')?.getAttribute('href')).toBe('/');
    expect(summary()).toBeNull();
  });

  describe('while the catalog loads', () => {
    beforeEach(() => catalog.status.set('loading'));

    it('shows placeholder lines, no summary: prices are not known yet', async () => {
      fill();
      await render();

      expect(page.querySelector('[aria-busy=true]')).not.toBeNull();
      expect(page.querySelectorAll('.line-skeleton')).toHaveLength(3);
      expect(summary()).toBeNull();
      expect(page.querySelector('[role=status]')?.textContent?.trim()).toBe('Loading your cart');
    });

    it('shows the empty state right away when there is nothing to load', async () => {
      await render();

      expect(page.querySelector('app-empty-state')).not.toBeNull();
    });
  });

  describe('when the catalog fails', () => {
    beforeEach(() => catalog.status.set('error'));

    it('offers to try again, keeps the cart and shows no total (no prices)', async () => {
      fill();
      const reload = vi.spyOn(catalog, 'reload');
      await render();

      const alert = page.querySelector('app-load-error');
      expect(alert?.textContent).toContain('Could not load your cart');
      expect(summary()).toBeNull();

      alert!.querySelector('button')!.click();
      expect(reload).toHaveBeenCalledTimes(1);
      expect(cart.lines()).toHaveLength(3);
    });

    it('still shows the empty state when the cart is empty: nothing needed loading', async () => {
      await render();

      expect(page.querySelector('app-empty-state')).not.toBeNull();
      expect(page.querySelector('app-load-error')).toBeNull();
    });
  });
});
