import { computed, inject, Injectable, Signal, signal } from '@angular/core';
import { Api } from '../api/api';
import { usersMe } from '../api/functions';
import { PublicUser } from '../api/models';

/**
 * Who is signed in (specs/001-auth, plan "State"). The session itself is the httpOnly cookie;
 * the app only knows the user from GET /api/users/me.
 *
 * `user()`: undefined = not known yet (start-up), null = signed out, PublicUser = signed in.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(Api);
  private readonly currentUser = signal<PublicUser | null | undefined>(undefined);

  readonly user: Signal<PublicUser | null | undefined> = this.currentUser.asReadonly();
  readonly isSignedIn = computed(() => !!this.user());

  /** Called once on app start: asks the API who the cookie belongs to. Never rejects. */
  async loadSession(): Promise<void> {
    try {
      this.currentUser.set(await this.api.invoke(usersMe));
    } catch {
      // 401 = no session. 5xx / network: we can't tell, so act as signed out rather than block start-up.
      this.currentUser.set(null);
    }
  }
}
