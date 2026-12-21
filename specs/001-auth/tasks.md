# 001 — Auth: tasks

- **Plan:** [plan.md](plan.md)

Ordered. Each task is small (one sitting), ends green (lint, tests, build) and refers to the
acceptance criteria it covers.

- [x] **T1.** `AuthService` with `user` signal and `loadSession()` on app start — covers AC-2.3 —
  done when: unit tests for 200 and 401 from `/users/me` pass.
- [x] **T2.** `authGuard` and `guestGuard`, `returnUrl` handling — covers AC-4.1 —
  done when: guard unit tests pass, an external `returnUrl` is ignored.
- [x] **T3.** Sign-up page (form, validators incl. passwords match, register + login) — covers AC-1.1–1.5 —
  done when: validator and component tests pass.
- [x] **T4.** Sign-in page (form, wrong credentials, "session expired" notice) — covers AC-2.1, 2.2 —
  done when: component tests pass.
- [x] **T5.** Header with sign out — covers AC-3.1 — done when: component test passes.
- [x] **T6.** `sessionExpiredInterceptor` — covers AC-4.2 — done when: interceptor unit test passes.
- [x] **T7.** e2e: sign up → sign out → sign in — covers AC-1.1, 2.1, 3.1 — done when: green in CI.
- [x] **T8.** Show / hide password on sign-up and sign-in (`revealable` on the design-system Text field, `eye` /
  `eye-off` icons) — covers AC-1.6, 2.4 — done when: Text field unit tests pass.
