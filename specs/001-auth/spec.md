# 001 — Auth: sign up, sign in, sign out

- **Status:** Draft (example written by Claude to show the format — review and change it)
- **Depends on:** gateway endpoints `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/users/me`

## Goal

A customer can create an account and sign in, so that they can place orders and see their own
orders. Pages that need an account are only reachable when signed in.

## User stories

- **US-1.** As a visitor, I want to create an account with my email and a password, so that I can buy things.
- **US-2.** As a customer, I want to sign in, so that I can see my orders and place new ones.
- **US-3.** As a customer, I want to sign out, so that nobody else can use my account on this device.
- **US-4.** As a customer, I want to be sent to sign in when my session is over, instead of seeing broken pages.

## Acceptance criteria

### US-1 Sign up

- **AC-1.1** Given the sign-up form, when I enter a valid email and a password of 8–72 characters and submit,
  then my account is created and I am signed in and taken to the catalog.
- **AC-1.2** Given the sign-up form, when the email is invalid or the password is shorter than 8 characters,
  then I see the error next to the field and the form is not sent.
- **AC-1.3** Given an email that is already registered, when I submit, then I see
  "An account with this email already exists" and a link to sign in.
- **AC-1.4** Given the sign-up form, when "Confirm password" does not match "Password", then I see
  "Passwords do not match" next to the confirmation field and the form is not sent. The check runs
  in the browser only: the API receives `{ email, password }` (it rejects unknown fields with 400).
- **AC-1.5** Given I submitted the form, while the request is in progress, then the submit button is
  disabled and shows progress (no double submit).
- **AC-1.6** Given the sign-up form, when I click the eye button in "Password" or "Confirm password",
  then that field shows what I typed and the button turns into "hide"; clicking it again hides the
  password. The button is announced as "Show password" with its pressed state, and the value is kept.

### US-2 Sign in

- **AC-2.1** Given a registered account, when I enter the correct email and password, then I am signed in
  and taken to the page I originally wanted (or the catalog).
- **AC-2.2** Given a wrong email or password, when I submit, then I see "Wrong email or password"
  (the same message for both — we don't reveal which emails exist).
- **AC-2.4** Given the sign-in form, the "Password" field has the same show / hide button as on sign-up (AC-1.6).
- **AC-2.3** Given I am signed in, when I reload the page, then I am still signed in (until the token expires).

### US-3 Sign out

- **AC-3.1** Given I am signed in, when I click "Sign out", then I am signed out, taken to the catalog,
  and protected pages are no longer reachable.

### US-4 Session expiry and protected pages

- **AC-4.1** Given I am not signed in, when I open a protected page (e.g. "My orders"),
  then I am taken to sign in and returned to that page afterwards.
- **AC-4.2** Given my token has expired, when any API call answers 401, then I am signed out and
  taken to sign in with the message "Your session has expired".

## States to design

| Screen | States |
|---|---|
| Sign up | empty, field errors (incl. passwords do not match), submitting, email taken, server error |
| Sign in | empty, field errors, submitting, wrong credentials, session expired message, server error |
| Header | signed out (Sign in / Sign up), signed in (email, Sign out) |

## API

| Method | Path | Success | Errors |
|---|---|---|---|
| POST | `/api/auth/register` `{ email, password }` | 201 `{ id, email, createdAt }` | 400 validation, 409 email taken |
| POST | `/api/auth/login` `{ email, password }` | 200 `{ accessToken }` + `Set-Cookie: access_token` | 400 validation, 401 wrong credentials |
| POST | `/api/auth/logout` | 204, clears the session cookie | — |
| GET | `/api/users/me` (cookie or Bearer) | 200 `{ id, email, createdAt }` | 401 no/expired token |

Note: register returns the user, not a token — "signed in after sign-up" (AC-1.1) means calling login right after.

**Decision: the session is an httpOnly cookie.** Implemented in the gateway:

- `POST /api/auth/login` also sets the token as a cookie: `httpOnly`, `Secure`, `SameSite=Strict`,
  `Path=/api`, `Max-Age` = token lifetime. The JSON body keeps `accessToken` for API clients and tests.
- `JwtAuthGuard` accepts the token from the cookie or from `Authorization: Bearer`.
- New `POST /api/auth/logout` clears the cookie (frontend JS cannot delete an httpOnly cookie).
- The frontend learns whether the user is signed in by calling `GET /api/users/me` on start (it cannot read the cookie).
- The browser app is served from the same origin as `/api` (dev proxy, reverse proxy in Docker), so no CORS with credentials is needed.

## Out of scope

- Password reset, email confirmation, social login.
- Refresh tokens (the backend has none yet; the session simply ends after 1 hour).
- Changing email or password.

## Open questions

- None. Resolved: sign-up has a "Confirm password" field (AC-1.4).
