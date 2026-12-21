# 001 — Auth: technical plan

- **Spec:** [spec.md](spec.md)
- **Design:** [`design/web.pen`](../../design/web.pen), page "Auth": `Sign up` (+ field errors, email taken, submitting, mobile), `Sign in` (+ wrong credentials, session expired, server error); `Header` component on "Design system"

## Routes

| Path | Component | Guard | Notes |
|---|---|---|---|
| `/sign-up` | `SignUpPage` | `guestGuard` (signed-in users go to `/`) | |
| `/sign-in` | `SignInPage` | `guestGuard` | Reads `?returnUrl=` and `?reason=expired` |
| protected pages (`/orders`, `/checkout`, ...) | — | `authGuard` | Defined here, used by 004 and 005 (AC-4.1) |

`authGuard` sends a signed-out user to `/sign-in?returnUrl=<the page>`.
After sign-in we only follow a `returnUrl` that starts with `/` (no open redirect to another site).

## Components

| Component | Kind | Does |
|---|---|---|
| `SignUpPage` | smart | Form (email, password, confirm), calls `AuthService.register` then `login` |
| `SignInPage` | smart | Form (email, password), calls `AuthService.login`, shows "session expired" notice |
| `HeaderComponent` | smart | Signed out: "Sign in" / "Sign up". Signed in: email + "Sign out" |

Form fields, buttons and alerts come from the design system components (shared, presentational).

## State

`AuthService` (`providedIn: 'root'`), signals only:

- `user = signal<PublicUser | null | undefined>(undefined)` — `undefined` = not known yet, `null` = signed out.
- `isSignedIn = computed(() => !!this.user())`.
- On app start (`provideAppInitializer`) it calls `GET /api/users/me`: 200 → user, 401 → `null` (AC-2.3).
  Any other error (5xx, network) → `null` too: `loadSession()` never rejects, otherwise the app would not start.
  Guards wait for this, so a reload never flashes the sign-in page.

Nothing is stored in `localStorage`: the session is the httpOnly cookie, the app only keeps the user object in memory.

## API calls and error mapping

| Call | Success → UI | Error → UI |
|---|---|---|
| `POST /auth/register` | then `login` with the same credentials → catalog (AC-1.1) | 409 → "An account with this email already exists" + link to sign in (AC-1.3); other (incl. 400: the browser checks the same rules first) → "Something went wrong. Try again." |
| `POST /auth/login` | `user` ← `GET /users/me`, go to `returnUrl` or `/` (AC-2.1) | 401 → "Wrong email or password" (AC-2.2); other → generic error |
| `POST /auth/logout` | `user` ← `null`, go to `/` (AC-3.1) | ignore errors: sign out locally anyway |
| `GET /users/me` | `user` ← response | 401 → `user` ← `null` |

`sessionExpiredInterceptor`: any **other** call that answers 401 → `user` ← `null`,
navigate to `/sign-in?reason=expired&returnUrl=<current page>` (AC-4.2).
Calls whose 401 is an expected answer (`/auth/*`, `/users/me`) are skipped: `AuthService` marks them
with the `SESSION_CHECK` `HttpContextToken` at the call site (not a URL list that a new endpoint can miss).
Only the first of several parallel 401s acts (the user is already signed out for the rest);
the error still reaches the caller.

## Testing

| AC | Test type | Where |
|---|---|---|
| 1.2, 1.4 | unit | sign-up form validators (`passwordsMatch`) |
| 1.3, 1.5, 2.2 | component | `SignUpPage`, `SignInPage` with a mocked `AuthService` |
| 2.3, 4.1 | unit | `AuthService.loadSession`, `authGuard`, `guestGuard` |
| 4.2 | unit | `sessionExpiredInterceptor` with `HttpTestingController` |
| 1.1, 2.1, 3.1 | e2e | sign up → catalog → sign out → sign in (Playwright, against the docker stack) |

## Risks and decisions

- **Typed reactive forms**, not template-driven: validators are plain functions and easy to unit-test.
- **Sign-up = register + login** (two calls): the API keeps register and login separate on purpose.
  If login fails right after register, show the sign-in page with the email filled in
  (passed in router navigation `state`, not in the URL: an email in a query string ends up in history and logs).
- **Refresh token (added later):** the access cookie lives 15 minutes, a refresh cookie (`Path=/api/auth`, 30 days, rotated on use) renews it. On a 401 the interceptor calls `POST /api/auth/refresh` once (shared by parallel calls) and repeats the request; if that fails, it signs out (AC-4.2). Logout revokes the session on the server.
