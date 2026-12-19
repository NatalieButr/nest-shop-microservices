import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../auth/services/auth.service';
import { CartService } from '../cart/cart.service';
import { Button } from '@shared/ui/button';
import { Icon } from '@shared/ui/icon';

/**
 * web.pen "Header" (signed-out / signed-in, cart count, "My orders" when signed in: 005).
 * While the user is not known yet (undefined) it renders as signed out; start-up waits for the session anyway.
 */
@Component({
  selector: 'app-header',
  imports: [RouterLink, RouterLinkActive, Button, Icon],
  templateUrl: './header.html',
  styleUrl: './header.scss',
  host: { role: 'banner' },
})
export class Header {
  private readonly _auth = inject(AuthService);
  private readonly _router = inject(Router);

  protected readonly user = this._auth.user;
  private readonly _cart = inject(CartService);
  protected readonly cartCount = this._cart.count;
  /** The badge is decoration; the link says the count in words. */
  protected readonly cartLabel = computed(() => {
    const count = this.cartCount();
    if (count === 0) return 'Cart, empty';
    return `Cart, ${count} ${count === 1 ? 'item' : 'items'}`;
  });
  protected readonly signingOut = signal(false);

  /** 001 AC-3.1: sign out, then the catalog (the current page may need a session). */
  protected async signOut(): Promise<void> {
    if (this.signingOut()) return;
    this.signingOut.set(true);
    try {
      await this._auth.logout();
      // 003 AC-3.2: shared devices. Not on an expired session: the user didn't ask to leave.
      this._cart.clear();
      await this._router.navigateByUrl('/');
    } finally {
      this.signingOut.set(false);
    }
  }
}
