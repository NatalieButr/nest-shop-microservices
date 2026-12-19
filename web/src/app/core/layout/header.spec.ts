import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { PublicUser } from '@api/models';
import { AuthService } from '../auth/services/auth.service';
import { CartService } from '../cart/cart.service';
import { fakeCatalog, GIFT_CARD_25, ICON_PACK } from '@testing/catalog';
import { Header } from './header';

const USER: PublicUser = {
  id: '7d2c3b4e-1f0a-4e2b-9c1d-2a3b4c5d6e7f',
  email: 'natalie@example.com',
  createdAt: '2026-12-01T10:00:00.000Z',
};

/** A promise the test resolves by hand, to look at the header while a request is in flight. */
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

/** 001-auth T5 — header, sign out (AC-3.1); 005-account T4 — "My orders". */
describe('Header', () => {
  let fixture: ComponentFixture<Header>;
  let header: HTMLElement;
  let router: Router;
  const user = signal<PublicUser | null | undefined>(null);
  const auth = { user, logout: vi.fn<AuthService['logout']>() };

  beforeEach(async () => {
    user.set(null);
    auth.logout.mockReset().mockImplementation(() => {
      user.set(null);
      return Promise.resolve();
    });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: auth },
        fakeCatalog().provider,
      ],
    });
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    fixture = TestBed.createComponent(Header);
    header = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  const link = (text: string) =>
    [...header.querySelectorAll('a')].find((a) => a.textContent?.trim() === text);
  const signOutButton = () =>
    [...header.querySelectorAll('button')].find((b) => b.textContent?.includes('Sign out'));

  const signIn = async () => {
    user.set(USER);
    await fixture.whenStable();
  };

  /** Clicks and lets the async handler and change detection finish. */
  const click = async (el: HTMLElement) => {
    el.click();
    await new Promise((r) => setTimeout(r));
    await fixture.whenStable();
  };

  it('is the page banner with a link to the catalog', () => {
    expect(header.getAttribute('role')).toBe('banner');
    expect(link('nest shop')?.getAttribute('href')).toBe('/');
    expect(link('Catalog')?.getAttribute('href')).toBe('/');
  });

  it('offers sign in and sign up to a signed-out visitor', () => {
    expect(link('Sign in')?.getAttribute('href')).toBe('/sign-in');
    expect(link('Sign up')?.getAttribute('href')).toBe('/sign-up');
    expect(signOutButton()).toBeUndefined();
  });

  it('shows the email and "Sign out" to a signed-in user', async () => {
    await signIn();

    expect(header.textContent).toContain(USER.email);
    expect(signOutButton()).toBeDefined();
    expect(link('Sign in')).toBeUndefined();
    expect(link('Sign up')).toBeUndefined();
  });

  it('signs out and opens the catalog (AC-3.1)', async () => {
    await signIn();
    await click(signOutButton()!);

    expect(auth.logout).toHaveBeenCalledTimes(1);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/');
    expect(link('Sign in')).toBeDefined();
  });

  it('empties the cart on sign out: shared devices (003-cart AC-3.2)', async () => {
    const cart = TestBed.inject(CartService);
    await signIn();
    cart.add(ICON_PACK.id);

    await click(signOutButton()!);

    expect(cart.lines()).toEqual([]);
  });

  it('ignores more clicks while signing out', async () => {
    const logout = deferred();
    auth.logout.mockReturnValue(logout.promise);
    await signIn();

    await click(signOutButton()!);
    expect(signOutButton()?.disabled).toBe(true);
    await click(signOutButton()!);
    expect(auth.logout).toHaveBeenCalledTimes(1);

    logout.resolve();
    await fixture.whenStable();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/');
  });

  describe('"My orders" (005-account T4, AC-1.1)', () => {
    const ordersLinks = () => header.querySelectorAll<HTMLAnchorElement>('a[href="/orders"]');
    const navLink = () =>
      header.querySelector('nav')?.querySelector<HTMLAnchorElement>('a[href="/orders"]');
    const iconLink = () => header.querySelector<HTMLAnchorElement>('.actions a[href="/orders"]');

    it('is not there for a signed-out visitor: the page needs a session', () => {
      expect(ordersLinks()).toHaveLength(0);
    });

    it('is in the main navigation for a signed-in user', async () => {
      await signIn();

      expect(navLink()?.textContent?.trim()).toBe('My orders');
    });

    it('has an icon twin next to the account for phones, where the navigation is hidden', async () => {
      await signIn();

      expect(iconLink()?.getAttribute('aria-label')).toBe('My orders');
      expect(iconLink()?.classList).toContain('orders');
    });

    it('goes away on sign out', async () => {
      await signIn();
      await click(signOutButton()!);

      expect(ordersLinks()).toHaveLength(0);
    });

    describe('current page', () => {
      beforeEach(async () => {
        vi.mocked(router.navigateByUrl).mockRestore();
        router.resetConfig([
          { path: 'orders', children: [] },
          { path: 'orders/:id', children: [] },
        ]);
        await signIn();
      });

      it('is marked on /orders', async () => {
        await router.navigateByUrl('/orders');
        await fixture.whenStable();

        expect(navLink()?.getAttribute('aria-current')).toBe('page');
        expect(navLink()?.classList).toContain('nav-link--active');
        expect(iconLink()?.getAttribute('aria-current')).toBe('page');
      });

      it('is not marked on an order page: that is not the list', async () => {
        await router.navigateByUrl('/orders/3f2a91c4-0000-4000-8000-000000000001');
        await fixture.whenStable();

        expect(navLink()?.getAttribute('aria-current')).toBeNull();
        expect(navLink()?.classList).not.toContain('nav-link--active');
      });
    });
  });

  describe('cart button (002-catalog T5, AC-2.1)', () => {
    const cartLink = () => header.querySelector<HTMLAnchorElement>('a[href="/cart"]');

    it('links to the cart, without a count while it is empty', () => {
      expect(cartLink()?.getAttribute('aria-label')).toBe('Cart, empty');
      expect(cartLink()?.querySelector('.cart-count')).toBeNull();
    });

    it('shows how many items are in the cart', async () => {
      const cart = TestBed.inject(CartService);
      cart.add(ICON_PACK.id);
      await fixture.whenStable();
      expect(cartLink()?.querySelector('.cart-count')?.textContent?.trim()).toBe('1');
      expect(cartLink()?.getAttribute('aria-label')).toBe('Cart, 1 item');

      cart.add(GIFT_CARD_25.id);
      await fixture.whenStable();
      expect(cartLink()?.querySelector('.cart-count')?.textContent?.trim()).toBe('2');
      expect(cartLink()?.getAttribute('aria-label')).toBe('Cart, 2 items');
    });

    it('is there for signed-in users too', async () => {
      await signIn();

      expect(cartLink()).not.toBeNull();
    });
  });
});
