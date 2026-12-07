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
  payments/      :3003  mock provider (declines > PAYMENT_DECLINE_ABOVE_CENTS); consumes order.created, publishes payment.*
  (planned) notifications
libs/common/            @app/common: event names, queue names, event contracts, shared DTOs,
                        JwtPayload, EventPublisher + MessagingModule
docker/postgres/init.sql  creates users_db, orders_db, payments_db
```

- **Sync:** client → API Gateway → services over REST (`@nestjs/axios`). Gateway passes downstream 4xx/5xx through, network errors become 503.
- **Async:** RabbitMQ **topic exchange `events`** (`EVENTS_EXCHANGE`). Routing key = event name. **One queue per consuming service** (`QUEUES`), bound with patterns (`order.*`, `payment.*`, `#`). Several replicas of one service may share its queue (competing consumers) — that is intended for scaling.
- `EventPublisher` is written directly on `amqp-connection-manager` (not Nest `ClientProxy`): asserts the exchange, publishes persistent JSON in Nest RMQ format `{ pattern, data }` so consumers can use `@EventPattern`.
- **Database per service** (PostgreSQL 17, TypeORM). A service never reads another service's DB. `synchronize` is on outside production for now — migrations are planned.
- Gateway forwards the verified user id to services in the `x-user-id` header (`USER_ID_HEADER`); services trust it because only the gateway can reach them.
- `libs/common/src/index.ts` imports `reflect-metadata` first: services import `@app/common` before `@nestjs/core`, and class-transformer decorators need it at import time.
- Consumers use `eventConsumerOptions(url, queue)` from `@app/common` (hybrid app: HTTP + RMQ); binding patterns live in `QUEUE_BINDINGS`.
- **Auth:** stateless JWT, shared `JWT_SECRET`. users-service signs (`{ sub: userId, email }`), gateway verifies in `JwtAuthGuard`; `@CurrentUser()` reads the payload.
- Order flow (choreography saga): `order.created` → payments → `payment.succeeded | payment.failed` → orders updates status; notifications reacts to all events.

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
npm run infra:up              # PostgreSQL + RabbitMQ (UI: http://localhost:15672, shop/shop)
npm run start:users
npm run start:gateway
npm test                      # jest, all *.spec.ts in apps/ and libs/
npm run build:all
```

## Roadmap

- [x] Step 1 — monorepo skeleton, Docker infra, gateway health check
- [x] Step 2 — users-service: register, login, JWT (Natalie wrote `AuthService`); verify `npm test -- auth` is green
- [x] Step 3 — orders-service: create order, publish `order.created`; bind queues to the exchange (Natalie wrote `OrdersService`)
- [x] Step 4 — payments-service (mock) + saga, orders reacts to payment results (Natalie wrote `PaymentsService.processOrder`, `OrdersService.markPaid/cancel`)
- [ ] Step 5 — notifications-service (emails via Mailtrap — Natalie has used it before)
- [ ] Step 6 — reliability: idempotent consumers, retries, dead-letter queue, Transactional Outbox, TypeORM migrations
- [ ] Step 7 — Dockerfiles for services, full `docker compose up`
- [ ] Step 8 — tests, GitHub Actions CI
- [ ] Possible later — deploy to AWS: first EC2 + docker compose via GitHub Actions, then optionally ECS Fargate + RDS + Amazon MQ with Terraform (destroy after demo; watch costs)

## Open questions to revisit with Natalie

- Race condition in `register`: two concurrent requests with the same email both pass `findByEmail`; the unique constraint fails → currently a 500. Handle Postgres error `23505` → `ConflictException`.
- User saved but `publish` failed (RabbitMQ down) → lost event. Leads to the Transactional Outbox pattern (step 6).
- Why bcrypt and not SHA-256; why identical errors on login; JWT can't be revoked before expiry (short access + refresh tokens).
