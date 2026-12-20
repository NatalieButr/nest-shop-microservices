# CLAUDE.md

Context for Claude Code sessions in this repository.

## Who and why

- Owner: Natallia (Natalie) Butrym — senior full-stack developer, frontend-oriented (React/Next.js/Angular), has NestJS production experience. Based in Warsaw.
- Goal: strengthen backend skills and build a portfolio project for senior full-stack / backend interviews. Learning matters more than speed.
- **Always reply in Russian.** Code, identifiers, commit messages and code comments are in English.

## How we work together

- **Mixed mode.** Claude writes infrastructure and boilerplate (Docker, configs, modules, wiring, messaging, CI, tests). Natalie writes the business logic (service methods with domain rules).
- For business logic, Claude does **not** write the solution up front. Claude explains the task step by step, prepares failing tests (TDD: red → green), then reviews Natalie's code: point out each problem, explain *why* it matters, show the fix only after she has tried.
- Explain concepts briefly with interview angles ("на собесе спросят..."), and end a step with 2–3 self-check questions.
- Before writing code, check the current state of the files — Natalie edits them between sessions.
- Run `npm test`, type checks and builds yourself before reporting a step as done.
- Do not commit or push unless Natalie asks. She usually commits herself after finishing her part.

## Architecture

Mini e-commerce backend, NestJS monorepo (`nest-cli.json`, `"monorepo": true`).

```
apps/
  api-gateway/   :3000  single entry point, global prefix /api, verifies JWT, proxies to services over HTTP
  users/         :3001  registration, login, issues JWT; publishes user.registered
  orders/        :3002  product catalog (seeded), orders; publishes order.created, consumes payment.*
  payments/      :3003  mock provider (declines > PAYMENT_DECLINE_ABOVE_CENTS); consumes order.created/order.cancelled, publishes payment.* (incl. payment.refunded)
  notifications/ :3004  consumes all events (#); local projection user_contacts (userId → email) from user.registered; emails via nodemailer (Mailtrap), dry-run logging when MAIL_HOST/MAIL_USER unset
libs/common/            @app/common: event names, queue names, event contracts, shared DTOs,
                        JwtPayload, EventPublisher + MessagingModule
docker/postgres/init.sql  creates users_db, orders_db, payments_db, notifications_db (runs only on a fresh volume)
```

- **Sync:** client → API Gateway → services over REST (`@nestjs/axios`). Gateway passes downstream 4xx/5xx through, network errors become 503.
- **Async:** RabbitMQ **topic exchange `events`** (`EVENTS_EXCHANGE`). Routing key = event name. **One queue per consuming service** (`QUEUES`), bound with patterns (`order.*`, `payment.*`, `#`). Several replicas of one service may share its queue (competing consumers) — that is intended for scaling.
- `EventPublisher` is written directly on `amqp-connection-manager` (not Nest `ClientProxy`): asserts the exchange, publishes persistent JSON in Nest RMQ format `{ pattern, data }` so consumers can use `@EventPattern`.
- **Database per service** (PostgreSQL 17, TypeORM). A service never reads another service's DB.
- **Migrations (6d):** `synchronize` is always off; schema changes only via migrations. Each service has `src/database/database.ts` (`<SVC>_DATABASE`: entity list + migration classes, shared by the app and the CLI via `postgresOptions` in `@app/common`) and `data-source.ts` (CLI only). Migrations are listed as classes, not a glob — webpack bundles each app into one file. They run on app startup (`migrationsRun`, `migrationsTransactionMode: 'each'`) unless `DB_MIGRATIONS_RUN=false`. Workflow: change the entity → `npm run migration -- <svc> generate <PascalName>` → read the SQL → add the class to `database.ts` → restart/`run`. `check` fails if entities and DB differ (for CI). A new entity must be added to `entities` in `database.ts` (no `autoLoadEntities`). Existing dev DBs were baselined (Init rows inserted into `migrations`, schema verified with `check`).
- Gateway forwards the verified user id to services in the `x-user-id` header (`USER_ID_HEADER`); services trust it because only the gateway can reach them.
- `libs/common/src/index.ts` imports `reflect-metadata` first: services import `@app/common` before `@nestjs/core`, and class-transformer decorators need it at import time.
- Consumers call `await connectEventConsumer(app, QUEUES.X)` in `main.ts` (hybrid app: HTTP + RMQ); binding patterns live in `QUEUE_BINDINGS`.
- **Reliability (6a):** `noAck: false`, `prefetchCount: 10`. `EventAckInterceptor` acks on success; on failure copies the message to `<queue>.retry` (per-message `expiration` = `EVENT_RETRY_DELAY_MS`, dead-letters back to `<queue>` via the default exchange) with `x-retry-count`/`x-last-error` headers, after `EVENT_MAX_RETRIES` to `<queue>.dlq`. The copy goes through `EventPublisher.sendToQueue` (confirm channel, 5 s timeout); the original is acked only after the broker confirmed it, otherwise `nack` with requeue (redelivered, never lost). Throw `NonRetriableError` to skip retries. Copy + ack is not atomic → handlers must be idempotent.
- **Idempotency (6b):** `EventPublisher.publish(event, data, eventId?)` puts the eventId into AMQP `messageId`; retries keep it. Handlers read it with `@EventId()` (missing id → `NonRetriableError` → DLQ). Two strategies: **natural key** (payments: one payment per `orderId` + provider idempotency key; orders: conditional `UPDATE`) and **dedup table** (`IdempotencyModule` → `processed_events`, `IdempotencyService.runOnce(eventId, work)` inserts the marker and runs `work` in one transaction).
- **Transactional Outbox (6c):** users/orders/payments never publish to RabbitMQ directly. `OutboxService.transaction(async (tx) => …)` runs one DB transaction: business writes only via `tx.manager`, events via `tx.publish` (INSERT into the service's `outbox` table). `OutboxRelay` (poll `OUTBOX_POLL_MS` + `kick()` after commit) picks rows in `seq` order (bigserial insert order: `created_at` is the tx start, the same for every event of one tx) with `FOR UPDATE SKIP LOCKED`, publishes with the row id as eventId, sets `published_at`; on failure bumps `attempts`/`last_error` and stops the batch (keeps order). At-least-once → consumers stay idempotent (6b). External calls (payment provider) stay outside the transaction. `UsersService.create(..., manager?)` accepts the tx manager. Specs use `FakeOutbox` (`@app/common/testing/fake-outbox`, specs only) with rollback semantics.
- **Docker (7):** one root `Dockerfile` for all services (`--build-arg SERVICE=<name>`): deps → `nest build` → prod-only `node_modules` → runtime `node:22-alpine`, `USER node`, `CMD node main.js`. Webpack keeps node_modules external, so the runtime needs prod deps. `docker-compose.yml`: infra + per-service `<svc>-migrate` one-shot jobs (`node main.js --migrate` → `runMigrations()` from `@app/common`, exits) + services with `DB_MIGRATIONS_RUN=false`, `depends_on: service_completed_successfully`, wget healthchecks on `/health`, `restart: unless-stopped`, `init: true`. Env: `env_file: .env`, then network addresses overridden (`postgres`, `rabbitmq`, `http://users:3001`). Postgres and RabbitMQ are published on 127.0.0.1 only (for `npm run start:*` and tests). Only the web app is published (`WEB_PUBLISHED_PORT`, default 8080): the API is reached through nginx at `:8080/api` (Swagger `:8080/api/docs`); the gateway stays on the Docker network so `X-Forwarded-For` from nginx can be trusted. Compose here is v2.20: `env_file` entries must be plain strings (no `required:`).
- **Tests & CI (8):** three levels. Unit specs next to the code (fakes, no infra). Integration in `test/integration` (`createTestDatabase(SERVICE_DATABASE)` creates a uniquely named DB and runs the real migrations; covers migrations up/down/no-drift, `OutboxRelay` incl. concurrent relays/SKIP LOCKED, `IdempotencyService`). E2E in `test/e2e`: black box through the gateway, saga polled until not PENDING. `.github/workflows/ci.yml`: jobs `checks` (lint, format, tsc, unit, build), `integration` (Postgres service container), `e2e` (`docker compose up --build`, API e2e via nginx `:8080/api`, then browser e2e with Playwright; logs + Playwright report on failure).
- **OpenAPI:** `@nestjs/swagger` 11.x (12.x needs Nest 12) with the CLI plugin enabled for the api-gateway project only (`nest-cli.json`: introspectComments, classValidatorShim, autoFillEnumName). Response shapes in `@app/common` are classes (plugin can't read interfaces); gateway controller methods have explicit `Promise<X>` return types; JSDoc on methods = summary. Swagger UI `/api/docs`, JSON `/api/docs/openapi.json`. Contract committed at `apps/api-gateway/openapi.json` (`npm run openapi:export` = build + `node main.js --openapi <file>`); CI fails if it differs from the code. CORS via `CORS_ORIGINS` (empty = off). Swagger UI is on unless `NODE_ENV=production`; `SWAGGER_ENABLED=true|false` forces it (compose sets `true` for the demo stack).
- **Config validation:** every app passes `validate: validateEnv(<Svc>Env)` to `ConfigModule.forRoot` (`@app/common` config/env-validation: class-validator schemas, chain `BaseEnv` → `MessagingEnv` → `DatabaseEnv` → `OutboxEnv`, per-service class in `apps/<svc>/src/config/<svc>.env.ts`). Startup fails listing every bad variable (values never printed). Empty value = unset; the config is returned **unchanged** (code keeps reading strings like `'false'`). `JWT_SECRET` ≥ 32 chars, the `.env.example` placeholder is rejected only with `NODE_ENV=production`. Each schema has a spec (`describeEnvSchema`): `.env.example` must pass, required keys listed. A new env variable → add it to the schema and `.env.example`.
- **Health:** `HealthModule.forService(name, { consumerQueue })` (`@nestjs/terminus` 11.x: 12.x is ESM-only) in users/orders/payments/notifications: `GET /health` = liveness (no deps), `GET /health/ready` = readiness (TypeORM ping + `EventPublisher.isConnected()`), 503 when a dependency is down. Consumers (orders, payments, notifications) pass `consumerQueue`: `DeadLetterMonitor` logs an ERROR every `DLQ_CHECK_MS` while `<queue>.dlq` is not empty and shows the count in readiness details (`deadLetters`, always up). Compose healthchecks use `/health/ready`; the gateway has liveness only (`/api/health`).
- **Security headers:** gateway: `helmet` in `app.setup.ts` (default CSP without `upgrade-insecure-requests`: no TLS yet). nginx: `web/nginx-security-headers.conf` (CSP `script-src 'self'`, `style-src 'self' 'unsafe-inline'` for Angular component styles, `frame-ancestors 'none'`, nosniff, Referrer-Policy, Permissions-Policy), included in every static location (nginx drops inherited `add_header` where a location has its own); `/api/` gets helmet's headers. Critical-CSS inlining is off in the production build (`inlineCritical: false`): it adds an inline `<script>` the CSP would block.
- **Rate limit:** `@nestjs/throttler` in the gateway, applied only by `@AuthThrottle()` on `POST /auth/login` and `/auth/register`: `AUTH_THROTTLE_LIMIT` per `AUTH_THROTTLE_TTL_MS` per client IP and route, 429 + `Retry-After`, in-memory (per gateway instance). Client IP behind nginx: `TRUST_PROXY` → express `trust proxy` (compose: `uniquelocal`), nginx overwrites `X-Forwarded-For` with `$remote_addr`; safe only because the gateway port is not published (a direct client could fake the header). nginx uses `location ^~ /api/` so its static-asset regex doesn't swallow Swagger's .js/.css. e2e suites need `AUTH_THROTTLE_LIMIT=1000` (CI sets it in `.env`). The web shows a "wait a minute" message on 429.
- Gotcha: RabbitMQ queue arguments are immutable — re-declaring a queue with different `x-*` args fails with `PRECONDITION_FAILED` and crashes the service. That's why the retry delay is per-message `expiration`, not queue `x-message-ttl`. Changing args of an existing queue = delete it (when empty) or use a RabbitMQ policy.
- Gotcha: `connectMicroservice()` registers handlers immediately, so interceptors must be set on the app **before** it, with `inheritAppConfig: true` (Nest warns "Cannot apply global interceptors" otherwise).
- **Auth:** stateless JWT, shared `JWT_SECRET`. users-service signs (`{ sub: userId, email }`), gateway verifies in `JwtAuthGuard`; `@CurrentUser()` reads the payload. Browser session = httpOnly cookie `access_token` (`SessionCookie`: HttpOnly, Secure unless `SESSION_COOKIE_SECURE=false`, SameSite=Strict, Path=/api, Max-Age = `JWT_EXPIRES_IN_SECONDS`), set by gateway `POST /auth/login` (body still returns `accessToken`), cleared by `POST /auth/logout` (204). Guard takes `Authorization: Bearer` first, then the cookie (`cookie-parser`, imported as `* as`: no esModuleInterop). Shared HTTP setup (prefix, cookie-parser, ValidationPipe, CORS) in `apps/api-gateway/src/app.setup.ts`, used by main.ts and `session.http.spec.ts` (gateway over real HTTP with a stubbed UsersClient).
- **Catalog:** reference data owned by migrations (`ReplaceCatalog` in orders), no app seed. `ProductCategory` enum (Postgres enum `product_category`). Test fixture `test/fixtures/catalog.ts` mirrors specs/000-product.
- **Web (`web/`):** separate Angular 22 workspace (own package.json; standalone, zoneless, Vitest, angular-eslint). Layers in `src/app`: `features/<name>/` → `core/` → `shared/` → `api/` (generated). A feature folder: `<name>.routes.ts` (mounted with `loadChildren` in `app.routes.ts`, one lazy chunk per feature), `pages/<page>/`, `components/<component>/` (presentational: inputs/outputs, no `inject`), and when needed `containers/` (smart non-page components), `services/`, `state/`, `types/`; no empty folders. `core/`: app-wide state and plumbing: `auth/` (same inner layout: services, guards, interceptors, validators, utils, sign-in/sign-up pages, `auth.routes.ts` spread into the root routes), `cart/` and `catalog/` stores, `layout/` (header). `shared/`: no app state (`ui/` components, money/order-id/category helpers). Relative imports stay inside a slice (`shared`, `core`, one feature); across slices use the aliases `@core/*`, `@shared/*`, `@api/*`, `@testing/*` (specs). Features have no alias: they never import each other; state used by several features moves to `core/`. Enforced by `no-restricted-imports` in `web/eslint.config.js`. Private class members start with `_` (`private readonly _api = inject(Api)`), enforced by `@typescript-eslint/naming-convention` (off for the generated `api/`). Tokens in `src/styles/tokens.scss` (from `specs/design-system.md`, same names as `web.pen` variables). API client generated by `ng-openapi-gen` into `src/app/api` with our own templates in `web/openapi-templates` (no "generated" banner or `eslint-disable`, `unknown` instead of `any`, `inject()`); `npm run api:generate` = generate → `eslint --fix` → `prettier`, so the client is linted and formatted like the rest of the code. Committed; CI fails on drift. Dev: `proxy.conf.json` `/api` → :3000. Docker: nginx serves the app and proxies `/api` to the gateway (one origin → session cookie without CORS), compose service `web` on `WEB_PUBLISHED_PORT` (8080). Gateway operationIds are short (`productsFindAll`). Browser e2e: Playwright in `web/e2e` (`npm run e2e` in `web/`, against the stack at `E2E_WEB_URL`, default :8080; Chromium only), own `tsconfig.e2e.json`, linted and formatted with the app; unit tests stay in Vitest. Spec helpers and fixtures (`fakeCatalog`, products) in `web/src/testing/`: part of `tsconfig.spec.json`, excluded from the app build; `setup.ts` (angular.json `test.options.setupFiles`) clears `localStorage` before every test.
- Order flow (choreography saga): `order.created` → payments → `payment.succeeded | payment.failed` → orders updates status; notifications reacts to all events. Saga timeout: `OrderTimeoutJob` (orders) every `ORDER_TIMEOUT_CHECK_MS` calls `OrdersService.cancelExpired(cutoff, limit)`: PENDING orders older than `ORDER_PAYMENT_TIMEOUT_MS` become CANCELLED (`PAYMENT_TIMEOUT_REASON`) with a conditional UPDATE (a payment that won the race keeps the order PAID) and `order.cancelled` via the outbox, one transaction per order; partial index `idx_orders_pending_created_at`. Compensation (payments): `processOrder` first claims the order with a `PROCESSING` row (unique `order_id`), then charges, then a conditional UPDATE `PROCESSING → SUCCEEDED|FAILED` + event (a found `PROCESSING` row = interrupted attempt → charge again with the same key). `refundCancelledOrder` on `order.cancelled`: no row → insert `CANCELLED` (blocks a late charge; on `23505` re-run); `PROCESSING` → record `cancel_reason` on the payment (conditional on PROCESSING, re-run if it lost) and ack, no waiting on retries; whoever settles the charge refunds it; `SUCCEEDED` → provider refund (key `refund-<orderId>`) + conditional `SUCCEEDED → REFUNDED` + `payment.refunded`. `PaymentReconcileJob` every `PAYMENT_RECONCILE_MS`: `PaymentsService.reconcile(staleBefore, limit)` charges PROCESSING payments older than `PAYMENT_STALE_AFTER_MS` again with the same key and settles them, and refunds SUCCEEDED payments with `cancel_reason` (partial indexes `idx_payments_processing_created_at`, `idx_payments_refund_owed`). The mock provider keeps idempotency keys in memory only (a real one keeps them server-side). Notifications email on `order.cancelled` and `payment.refunded`.

## Conventions

- Events are facts in past tense: `<entity>.<what_happened>`. Payload types live in `libs/common/src/contracts`; dates as ISO strings.
- Money in integer minor units (cents), never floats.
- Import shared code from `@app/common` (not deep paths).
- DTOs with `class-validator`; global `ValidationPipe({ whitelist, forbidNonWhitelisted, transform })`.
- Passwords: `bcryptjs`, async `hash`/`compare` only (never `*Sync` — blocks the event loop). Same error for unknown email and wrong password.
- Code comments: English, minimal (Natalie removed the long Russian comments — keep it that way).
- Commit style: Conventional Commits (`feat(users): ...`, `chore: ...`).

## Commands

```bash
cp .env.example .env          # then fill JWT_SECRET
npm install
npm run infra:up              # PostgreSQL + RabbitMQ only (UI: http://localhost:15672, shop/shop)
npm run stack:up              # everything in Docker (build, migrate, start); stack:logs, stack:down
npm run start:users
npm run start:gateway
npm test                      # unit: jest, all *.spec.ts in apps/ and libs/
npm run test:int              # integration (test/integration/*.int-spec.ts): needs Postgres; fresh DB per suite with migrations
npm run test:e2e              # e2e (test/e2e/*.e2e-spec.ts) against a running stack, E2E_BASE_URL (default :8080/api, through nginx)
# e2e suites sign up many users from one IP: start the stack with AUTH_THROTTLE_LIMIT=1000 npm run stack:up
npm --prefix web run e2e      # browser e2e (web/e2e, Playwright) against the stack, E2E_WEB_URL (default :8080); first: npx --prefix web playwright install chromium
npm run lint                  # ESLint (flat config, type-checked); npm run format:check for Prettier
npm run build:all
npm run migration -- orders generate AddSomething   # also: create | run | revert | show | check
```

## Roadmap

- [x] Step 1 — monorepo skeleton, Docker infra, gateway health check
- [x] Step 2 — users-service: register, login, JWT (Natalie wrote `AuthService`); verify `npm test -- auth` is green
- [x] Step 3 — orders-service: create order, publish `order.created`; bind queues to the exchange (Natalie wrote `OrdersService`)
- [x] Step 4 — payments-service (mock) + saga, orders reacts to payment results (Natalie wrote `PaymentsService.processOrder`, `OrdersService.markPaid/cancel`)
- [x] Step 5 — notifications-service (emails via Mailtrap — Natalie has used it before); Natalie wrote `NotificationsService`
- [x] Step 6 — reliability, in parts:
  - [x] 6a — manual ack, retries via retry queue + TTL, dead-letter queue
  - [x] 6b — idempotent consumers: eventId in `messageId`, `processed_events` + `runOnce`, provider idempotency key (Natalie wrote `PaymentsService.processOrder` idempotency and `NotificationsService` dedup)
  - [x] 6c — Transactional Outbox (Natalie converted `AuthService.register`, `OrdersService.create`; verified live with RabbitMQ stopped: events wait in `outbox`, delivered after restart)
  - [x] 6d — TypeORM migrations instead of `synchronize` (Init per service, baseline of existing dev DBs, `npm run migration`)
- [x] Step 7 — Dockerfile for services, full `docker compose up` (migration jobs, healthchecks)
- [x] Step 8 — integration + e2e tests, GitHub Actions CI (Natalie handled the concurrent `register` race: `23505` → 409)
- [x] Step 9 — Angular web frontend (`web/`), spec-driven: `specs/` (README explains the flow: spec.md → Pencil design → plan.md → tasks.md → code). Natalie writes specs and components; Claude does API contract (OpenAPI on gateway, generated client), scaffolding, CI/Docker, reviews. Specs are in English.
- [ ] Possible later — deploy to AWS: first EC2 + docker compose via GitHub Actions, then optionally ECS Fargate + RDS + Amazon MQ with Terraform (destroy after demo; watch costs)

## Open questions to revisit with Natalie

- Published outbox rows are never deleted: add a cleanup job (e.g. delete `published_at < now() - 7 days`).
- Optional: name the users email unique constraint (`uq_users_email`) via a migration and check `driverError.constraint` in `isUniqueViolation`.
- Why bcrypt and not SHA-256; why identical errors on login; JWT can't be revoked before expiry (short access + refresh tokens).
