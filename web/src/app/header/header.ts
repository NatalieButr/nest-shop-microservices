import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';

/**
 * web.pen "Header" (signed-out / signed-in). Cart (003) and "My orders" (004) are added with their features.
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
