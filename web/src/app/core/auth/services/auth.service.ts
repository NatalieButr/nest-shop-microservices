import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, Signal, signal } from '@angular/core';
import { Api } from '@api/api';
import { authLogin, authLogout, authRefresh, authRegister, usersMe } from '@api/functions';
import { LoginDto, PublicUser, RegisterDto } from '@api/models';
import { sessionCheck } from './session-check';

/**
 * Outcome of renewing the session:
 * - renewed: fresh cookies are set (by this call, or by another tab a moment ago: 409);
 * - expired: the session is over (401), sign in again;
 * - unavailable: the API failed (5xx, network); the session may be fine, so don't sign out.
 */
export type RefreshResult =
  { status: 'renewed' } | { status: 'expired' } | { status: 'unavailable'; error: unknown };

/**
 * Who is signed in (specs/001-auth, plan "State"). The session itself is two httpOnly cookies:
 * a short-lived access token and a refresh token; the app only knows the user from GET /api/users/me.
 *
 * `user()`: undefined = not known yet (start-up), null = signed out, PublicUser = signed in.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly _api = inject(Api);
  private readonly _currentUser = signal<PublicUser | null | undefined>(undefined);
  private _refreshing: Promise<RefreshResult> | null = null;

  readonly user: Signal<PublicUser | null | undefined> = this._currentUser.asReadonly();
  readonly isSignedIn = computed(() => !!this.user());

  /** Called once on app start: asks the API who the cookie belongs to. Never rejects. */
  async loadSession(): Promise<void> {
    try {
      this._currentUser.set(await this._whoAmI());
    } catch {
      // 401 = no session. 5xx / network: we can't tell, so act as signed out rather than block start-up.
      this._currentUser.set(null);
    }
  }

  /** Creates the account. Does not sign in: the API keeps register and login separate. Rejects with HttpErrorResponse. */
  async register(credentials: RegisterDto): Promise<void> {
    await this._api.invoke(authRegister, { body: credentials }, sessionCheck());
  }

  /** The gateway sets the session cookie; then we ask who we are. Rejects with HttpErrorResponse. */
  async login(credentials: LoginDto): Promise<void> {
    await this._api.invoke(authLogin, { body: credentials }, sessionCheck());
    this._currentUser.set(await this._api.invoke(usersMe, {}, sessionCheck()));
  }

  /** Never rejects: if the API fails, the user is still signed out in this tab (plan: "ignore errors"). */
  async logout(): Promise<void> {
    try {
      await this._api.invoke(authLogout, {}, sessionCheck());
    } catch {
      // The cookie may survive until it expires; the next /users/me after a reload decides.
    } finally {
      this.clearSession();
    }
  }

  /**
   * Renews the session from the refresh cookie (the access token expired). Calls made at the same
   * time share one request: the refresh token is single-use. Never rejects.
   */
  refresh(): Promise<RefreshResult> {
    this._refreshing ??= this._api
      .invoke(authRefresh, {}, sessionCheck())
      .then(
        (): RefreshResult => ({ status: 'renewed' }),
        (error: unknown): RefreshResult => {
          const status = error instanceof HttpErrorResponse ? error.status : 0;
          // 409: another tab refreshed with the same cookie a moment ago; its new cookies are ours too.
          if (status === 409) return { status: 'renewed' };
          if (status === 401) return { status: 'expired' };
          return { status: 'unavailable', error };
        },
      )
      .finally(() => (this._refreshing = null));
    return this._refreshing;
  }

  /** GET /users/me; after a long pause the access cookie is gone, so renew it once and ask again. */
  private async _whoAmI(): Promise<PublicUser> {
    try {
      return await this._api.invoke(usersMe, {}, sessionCheck());
    } catch (error) {
      if (
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        (await this.refresh()).status === 'renewed'
      ) {
        return this._api.invoke(usersMe, {}, sessionCheck());
      }
      throw error;
    }
  }

  /** Forgets the user in this tab only. sessionExpiredInterceptor calls it when the cookie is no longer valid. */
  clearSession(): void {
    this._currentUser.set(null);
  }
}
