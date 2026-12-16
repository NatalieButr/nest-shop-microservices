import { computed, inject, Injectable, Signal, signal } from '@angular/core';
import { Api } from '../api/api';
import { authLogin, authLogout, authRegister, usersMe } from '../api/functions';
import { LoginDto, PublicUser, RegisterDto } from '../api/models';
import { sessionCheck } from './session-check';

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
      this.currentUser.set(await this.api.invoke(usersMe, {}, sessionCheck()));
    } catch {
      // 401 = no session. 5xx / network: we can't tell, so act as signed out rather than block start-up.
      this.currentUser.set(null);
    }
  }

  /** Creates the account. Does not sign in: the API keeps register and login separate. Rejects with HttpErrorResponse. */
  async register(credentials: RegisterDto): Promise<void> {
    await this.api.invoke(authRegister, { body: credentials }, sessionCheck());
  }

  /** The gateway sets the session cookie; then we ask who we are. Rejects with HttpErrorResponse. */
  async login(credentials: LoginDto): Promise<void> {
    await this.api.invoke(authLogin, { body: credentials }, sessionCheck());
    this.currentUser.set(await this.api.invoke(usersMe, {}, sessionCheck()));
  }

  /** Never rejects: if the API fails, the user is still signed out in this tab (plan: "ignore errors"). */
  async logout(): Promise<void> {
    try {
      await this.api.invoke(authLogout, {}, sessionCheck());
    } catch {
      // The cookie may survive until it expires; the next /users/me after a reload decides.
    } finally {
      this.clearSession();
    }
  }

  /** Forgets the user in this tab only. sessionExpiredInterceptor calls it when the cookie is no longer valid. */
  clearSession(): void {
    this.currentUser.set(null);
  }
}
