# nest-shop-microservices

[![CI](https://github.com/NatalieButr/nest-shop-microservices/actions/workflows/ci.yml/badge.svg)](https://github.com/NatalieButr/nest-shop-microservices/actions/workflows/ci.yml)

A small online shop for digital goods, built as **five NestJS microservices** with an **Angular** front end. Services talk over REST through an API gateway and over **RabbitMQ events**. Each service owns its own PostgreSQL database.

The business domain is deliberately simple. The project is about what happens around it: not losing or duplicating an event between the database and the broker, a payment that arrives after its order was cancelled, two browser tabs refreshing the same session at once.

![Catalog](docs/screenshots/catalog.png)

| Cart | Order, paid through the saga | Order history |
|---|---|---|
| ![Cart](docs/screenshots/cart.png) | ![Order](docs/screenshots/order-paid.png) | ![Orders](docs/screenshots/orders.png) |

## What this project demonstrates

| Problem | Solution | Code |
|---|---|---|
| Saving data and publishing an event atomically | Transactional outbox: the event is a row in the same transaction; a relay publishes rows in order with `FOR UPDATE SKIP LOCKED` | [`outbox.service.ts`](libs/common/src/outbox/outbox.service.ts), [`outbox-relay.ts`](libs/common/src/outbox/outbox-relay.ts) |
| At-least-once delivery means duplicates | Idempotent consumers: a natural key (one payment per order, conditional status updates) or a `processed_events` table written in the handler's transaction | [`idempotency.service.ts`](libs/common/src/idempotency/idempotency.service.ts), [`payments.service.ts`](apps/payments/src/payments/payments.service.ts) |
| A handler fails | Manual ack, delayed retries through a retry queue with a per-message TTL, then a dead-letter queue; the copy is confirmed by the broker before the original is acked | [`event-ack.interceptor.ts`](libs/common/src/messaging/event-ack.interceptor.ts), [`retry-policy.ts`](libs/common/src/messaging/retry-policy.ts) |
| A transaction that spans services | Choreography saga with a timeout and compensation: an unpaid order is cancelled, a late payment is refunded, a reconciler finishes interrupted charges and refunds | [`orders.service.ts`](apps/orders/src/orders/orders.service.ts), [`payment-reconcile.job.ts`](apps/payments/src/payments/payment-reconcile.job.ts) |
| Sessions in the browser | Short-lived JWT plus rotating refresh tokens in httpOnly cookies; reuse of a rotated token revokes the whole session, except for a parallel-tab race | [`refresh-tokens.service.ts`](apps/users/src/auth/refresh-tokens.service.ts), [`auth.controller.ts`](apps/api-gateway/src/auth/auth.controller.ts) |
| Following one user action across services | Correlation id from the HTTP request through the outbox and RabbitMQ to every consumer; JSON logs | [`correlation.ts`](libs/common/src/correlation/correlation.ts) |
| Is the service ready, are messages stuck? | Liveness and readiness probes (database + broker), a monitor that reports a non-empty dead-letter queue | [`health/`](libs/common/src/health) |
| Schema changes | TypeORM migrations only (`synchronize` off), run by one-shot jobs before services start; CI fails on drift | [`migrations.int-spec.ts`](test/integration/migrations.int-spec.ts) |
| A stable API contract for the front end | OpenAPI generated from the code, committed, checked in CI; the Angular client is generated from it | [`openapi.json`](apps/api-gateway/openapi.json), [`web/src/app/api`](web/src/app/api) |

## Architecture

```mermaid
flowchart LR
    Browser --> Nginx["nginx<br/>Angular app"]
    Nginx -->|/api| GW[api-gateway<br/>JWT, rate limit]
    GW -->|REST| Users[users]
    GW -->|REST| Orders[orders]
    Users -.->|events| MQ[(RabbitMQ<br/>topic exchange)]
    Orders <-.->|events| MQ
    Payments[payments] <-.->|events| MQ
    MQ -.->|events| Notifications[notifications]
    Users --- UDB[(users_db)]
    Orders --- ODB[(orders_db)]
    Payments --- PDB[(payments_db)]
    Notifications --- NDB[(notifications_db)]
```

| Service | Responsibility | Publishes | Consumes |
|---|---|---|---|
| api-gateway | Single entry point: verifies the JWT, rate-limits sign-in, sets session cookies, forwards to services | | |
| users | Sign-up, sign-in, refresh tokens | `user.registered` | |
| orders | Product catalog, orders, payment timeout | `order.created`, `order.paid`, `order.cancelled` | `payment.*` |
| payments | Mock payment provider, refunds, reconciliation | `payment.succeeded`, `payment.failed`, `payment.refunded` | `order.*` |
| notifications | Emails (Mailtrap or a dry-run log), its own copy of user emails | | all events |

Only nginx is published to the host. The gateway and the services stay on the private Docker network: services trust the user id the gateway forwards, and the rate limit trusts the client IP nginx sets.

### Order saga

```mermaid
sequenceDiagram
    participant O as orders
    participant P as payments
    participant N as notifications
    O->>O: order PENDING + order.created (one transaction)
    O-)P: order.created
    P->>P: claim the order (PROCESSING row), charge the provider
    alt charge succeeded
        P-)O: payment.succeeded
        O->>O: PENDING → PAID (conditional) + order.paid
        O-)N: order.paid → "paid" email
    else declined
        P-)O: payment.failed
        O->>O: PENDING → CANCELLED + order.cancelled
    end
    opt no payment result in time
        O->>O: timeout job: PENDING → CANCELLED + order.cancelled
        O-)P: order.cancelled
        P->>P: refund if already charged, block a late charge otherwise
        P-)N: payment.refunded → "refunded" email
    end
```

Every status change is a conditional `UPDATE ... WHERE status = 'PENDING'`, so whichever arrives first, the payment or the timeout, wins, and the other side compensates. Notifications send the "paid" email on `order.paid`, not on `payment.succeeded`: a payment for an order that was already cancelled is refunded, never announced.

## Design decisions and trade-offs

- **Choreography, not orchestration.** Three participants and one happy path: events are enough, and no service owns the whole flow. With more steps or branching an orchestrator (a state machine in one place) would be easier to follow and debug.
- **Outbox polling, not CDC.** A relay polls the `outbox` table (and is woken right after a commit). Debezium-style CDC gives lower latency without polling, but adds Kafka Connect or a WAL reader to run. Order is kept by a `bigserial` column: `created_at` is the same for every row of one transaction.
- **Idempotency by a natural key where one exists.** Payments have one row per order and an idempotency key at the provider; orders change status with conditional updates. A generic `processed_events` table is used only where there is no natural key (notifications).
- **Retry delay as a per-message TTL.** RabbitMQ queue arguments can't be changed after declaration, so a queue-level `x-message-ttl` would make the delay impossible to tune without deleting queues.
- **Refresh-token rotation with reuse detection.** A revoked token presented again is treated as theft and ends the session, unless it comes within 10 seconds while the session still has a live token: that is two tabs refreshing at once, answered with 409, and the session is kept.
- **Cookies for the browser, Bearer for scripts.** The front end never sees the tokens (httpOnly, `SameSite=Strict`, the refresh cookie scoped to `/api/auth`); the gateway also accepts `Authorization: Bearer` for API clients and tests.
- **Keyset pagination** for the order history: `(created_at, id) < cursor`, compared in SQL so microseconds survive, with a matching index. OFFSET gets slower and skips or repeats rows while new orders arrive.
- **Money in integer cents** with `CHECK` constraints in the database, never floats.

### Deliberate simplifications

- The payment provider is a mock: it declines amounts above a configured limit and keeps idempotency keys in memory.
- The sign-in rate limit is in memory, per gateway instance (Redis would share it between replicas).
- No TLS in the Docker setup; cookies are `Secure` unless `SESSION_COOKIE_SECURE=false` for local HTTP.
- The catalog is reference data shipped in a migration; there is no admin UI.

## Testing

| Level | What | Where |
|---|---|---|
| Unit | Services with fakes (including an outbox fake with rollback semantics), no infrastructure | `*.spec.ts` next to the code |
| Integration | Real PostgreSQL, a fresh database per suite with real migrations: outbox relay with concurrent relays, idempotency, refresh-token races, timeouts and refunds, migrations up/down/no drift | [`test/integration`](test/integration) |
| API end-to-end | Black box through nginx and the gateway against the full Docker stack, polling the saga until the order settles | [`test/e2e`](test/e2e) |
| Browser end-to-end | Playwright against the same stack: sign-up, cart, checkout, order history | [`web/e2e`](web/e2e) |
| Front-end unit | Vitest for components, stores and interceptors | `web/src/**/*.spec.ts` |

[CI](.github/workflows/ci.yml) runs all of them on every push: lint, format, type check, `npm audit`, unit tests and build; integration tests with a PostgreSQL service container; then `docker compose up --build` with API and browser end-to-end tests. It also fails if the committed OpenAPI contract or the generated client differ from the code. Dependabot keeps dependencies up to date.

## Front end

Angular 22 (standalone components, signals, zoneless), in [`web/`](web). Features are lazy-loaded and isolated: a feature never imports another one, shared state lives in `core/`, and ESLint enforces the layers. Every feature started as a spec in [`specs/`](specs) (user stories with acceptance criteria → design → plan → tasks), and the tests refer to those acceptance criteria.

## Tech stack

| Area | Tools |
|---|---|
| Back end | NestJS 11, TypeScript, TypeORM, class-validator |
| Messaging | RabbitMQ (topic exchange, `amqp-connection-manager`, publisher confirms) |
| Database | PostgreSQL 17, one database per service, migrations |
| Front end | Angular 22, generated OpenAPI client (`ng-openapi-gen`), Vitest, Playwright |
| API | REST, OpenAPI / Swagger UI, helmet, rate limiting |
| Infrastructure | Docker (one multi-stage image definition, non-root), Docker Compose (migration jobs, healthchecks), nginx |
| Quality | Jest, ESLint, Prettier, GitHub Actions, Dependabot |

## Project structure

```
apps/
  api-gateway/     entry point: JWT, session cookies, rate limit, OpenAPI
  users/           sign-up, sign-in, refresh tokens
  orders/          catalog, orders, payment timeout
  payments/        mock provider, refunds, reconciliation
  notifications/   emails, local copy of user contacts
libs/common/       event names and contracts, shared DTOs, messaging (publisher, ack/retry/DLQ),
                   outbox, idempotency, health, correlation id and logging, config validation
web/               Angular app (+ nginx config for Docker)
specs/             feature specs for the front end
design/            screens and design system (Pencil file)
test/              integration and API end-to-end tests
docker/            PostgreSQL init script (one database per service)
```

## Getting started

Requirements: Docker, Node.js 22.

```bash
cp .env.example .env      # set JWT_SECRET (at least 32 characters)
npm install
npm run stack:up          # builds images, runs migrations, starts everything
```

Then open http://localhost:8080. API docs (Swagger UI): http://localhost:8080/api/docs. RabbitMQ management: http://localhost:15672 (`shop` / `shop`).

Orders above $1,000 are declined by the mock provider, so you can see both outcomes of the saga. Without `MAIL_HOST`/`MAIL_USER` the emails are written to the notifications log (`npm run stack:logs`).

```bash
npm run stack:logs
npm run stack:down
```

### Local development

```bash
npm run infra:up             # PostgreSQL + RabbitMQ only
npm run start:users          # http://localhost:3001/health
npm run start:orders         # :3002
npm run start:payments       # :3003
npm run start:notifications  # :3004
npm run start:gateway        # http://localhost:3000/api/health
npm --prefix web start       # http://localhost:4200, /api proxied to :3000
```

### Try the API

```bash
curl -X POST localhost:8080/api/auth/register -H 'Content-Type: application/json' \
  -d '{"email":"jane@example.com","password":"super-secret"}'

curl -X POST localhost:8080/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"jane@example.com","password":"super-secret"}'

curl localhost:8080/api/products

curl -X POST localhost:8080/api/orders -H "Authorization: Bearer <accessToken>" \
  -H 'Content-Type: application/json' \
  -d '{"items":[{"productId":"10000000-0000-4000-8000-000000000001","quantity":1}]}'

curl localhost:8080/api/orders/<orderId> -H "Authorization: Bearer <accessToken>"
```

## Development

```bash
npm test               # unit tests
npm run test:int       # integration tests (needs npm run infra:up)
npm run test:e2e       # API e2e against a running stack (AUTH_THROTTLE_LIMIT=1000 npm run stack:up)
npm --prefix web test  # front-end unit tests
npm --prefix web run e2e   # browser e2e against the stack
npm run lint
npm run format:check
npm run build:all

# Migrations: change an entity, generate, review the SQL, register the class in database.ts
npm run migration -- orders generate AddSomething
npm run migration -- orders run      # also: create | revert | show | check
```

## Possible next steps

- Metrics and tracing (Prometheus, OpenTelemetry) on top of the correlation id.
- An AsyncAPI description of the events, next to the OpenAPI contract.
- Deployment to AWS: EC2 with Docker Compose first, then ECS Fargate, RDS and Amazon MQ with Terraform.

## How it was built

Developed with an AI coding agent (Claude Code). The author set the direction, wrote the feature specs and made the design decisions; the agent wrote most of the code, and every change was reviewed and tested before it was committed.

## License

[MIT](LICENSE)
