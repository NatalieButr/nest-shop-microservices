import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { CartService } from '../cart/cart.service';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';

/**
 * web.pen "Header" (signed-out / signed-in, cart count). "My orders" comes with 005.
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
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly user = this.auth.user;
  protected readonly cartCount = inject(CartService).count;
  /** The badge is decoration; the link says the count in words. */
  protected readonly cartLabel = computed(() => {
    const count = this.cartCount();
    if (count === 0) return 'Cart, empty';
    return `Cart, ${count} ${count === 1 ? 'item' : 'items'}`;
  });
  protected readonly signingOut = signal(false);

  /** AC-3.1: sign out, then the catalog (the current page may need a session). */
  protected async signOut(): Promise<void> {
    if (this.signingOut()) return;
    this.signingOut.set(true);
    try {
      await this.auth.logout();
      await this.router.navigateByUrl('/');
    } finally {
      this.signingOut.set(false);
    }
  }
}
