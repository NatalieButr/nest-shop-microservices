# nest-shop-microservices

A mini e-commerce backend built as a set of **NestJS microservices** that talk to each other via **REST** (through an API Gateway) and **asynchronous events** (RabbitMQ). Each service owns its own PostgreSQL database.

> Learning / portfolio project: the goal is to show real-world microservice patterns — API Gateway, database per service, event-driven communication, choreography-based saga, transactional outbox, idempotent consumers, retries and dead-letter queues, schema migrations.

## Architecture

```mermaid
flowchart TB
    Client --> GW[API Gateway]
    GW -->|REST| Users[users-service]
    GW -->|REST| Orders[orders-service]
    Users <-.->|events| MQ[(RabbitMQ)]
    Orders <-.->|events| MQ
    Payments[payments-service] <-.->|events| MQ
    Notifications[notifications-service] <-.->|events| MQ
    Users --- UDB[(users_db)]
    Orders --- ODB[(orders_db)]
    Payments --- PDB[(payments_db)]
    Notifications --- NDB[(notifications_db)]
```

### Order flow (choreography saga)

1. `POST /api/orders` → orders-service saves the order with status `PENDING` and publishes `order.created`.
2. payments-service consumes `order.created`, processes a (mock) payment and publishes `payment.succeeded` or `payment.failed`.
3. orders-service consumes the payment result and moves the order to `PAID` or `CANCELLED`.
4. notifications-service sends an email for each of these events.

### Reliability

- **Transactional outbox.** Services never publish to RabbitMQ directly: business data and the event are written in one DB transaction (`outbox` table), and a relay publishes pending rows (`FOR UPDATE SKIP LOCKED`). If RabbitMQ is down, requests still succeed and events are delivered later.
- **At-least-once delivery, idempotent consumers.** The outbox row id travels as the AMQP `messageId`. Consumers deduplicate by a natural key (one payment per order, conditional status update) or by a `processed_events` table.
- **Retries and DLQ.** Manual ack: a failed message goes to `<queue>.retry` with a per-message TTL and comes back to the queue; after `EVENT_MAX_RETRIES` it lands in `<queue>.dlq`.
- **Topic exchange `events`.** One queue per consuming service, so replicas of a service share work (competing consumers).
- **Migrations.** `synchronize` is off; each service owns its TypeORM migrations, applied on startup (`DB_MIGRATIONS_RUN`).

## Tech stack

| Area | Tools |
|---|---|
| Framework | NestJS 11, TypeScript |
| Messaging | RabbitMQ (topic exchange, `amqp-connection-manager`, `@nestjs/microservices` RMQ consumers) |
| Database | PostgreSQL 17, one DB per service, TypeORM with migrations |
| Infra | Docker (multi-stage, non-root), Docker Compose (healthchecks, migration jobs) |
| Quality | Jest (unit, integration on PostgreSQL, e2e on docker compose), ESLint, Prettier, GitHub Actions |

## Project structure

```
apps/
  api-gateway/        # single entry point for clients, JWT verification
  users/              # registration, login, issues JWT
  orders/             # product catalog, orders, publishes order.created, reacts to payment results
  payments/           # mock payment provider, consumes order.created, publishes payment.*
  notifications/      # emails (Mailtrap) for every event, local projection of user contacts
libs/
  common/             # event names and contracts, shared DTOs, messaging (publisher, ack/retry),
                      # outbox, idempotency, shared DB options
  <service>/src/database/
    database.ts       # entities + migration classes of the service
    migrations/       # TypeORM migrations
docker/
  postgres/init.sql   # creates a database per service
scripts/
  migration.js        # TypeORM CLI wrapper: npm run migration -- <service> <command>
```

## Getting started

### Everything in Docker

```bash
cp .env.example .env      # set JWT_SECRET
npm run stack:up          # builds images, runs migrations, starts all services
curl localhost:8080/api/health   # the web app and the API: http://localhost:8080
npm run stack:logs
npm run stack:down
```

One multi-stage `Dockerfile` builds any service (`--build-arg SERVICE=orders`): webpack bundle + production `node_modules`, runs as a non-root user. Migrations run in one-shot `<service>-migrate` jobs (`node main.js --migrate`); services start only after their job succeeds and never migrate themselves (`DB_MIGRATIONS_RUN=false`). Only the web app is published to the host (`WEB_PUBLISHED_PORT`, default 8080): nginx serves Angular and proxies `/api` to the gateway, which stays on the private Docker network (so the rate limit can trust the client IP that nginx forwards).

### Local development

```bash
cp .env.example .env
npm install
npm run infra:up          # PostgreSQL + RabbitMQ only
npm run start:users       # http://localhost:3001/health
npm run start:orders      # http://localhost:3002/health
npm run start:payments    # http://localhost:3003/health
npm run start:notifications  # http://localhost:3004/health
npm run start:gateway     # http://localhost:3000/api/health
npm --prefix web start    # http://localhost:4200 (web app, /api proxied to :3000)
```

### Try it

Against the local gateway (`start:gateway`); for the Docker stack use `localhost:8080` instead.

```bash
curl -X POST localhost:3000/api/auth/register -H 'Content-Type: application/json' \
  -d '{"email":"natalie@example.com","password":"super-secret"}'

curl -X POST localhost:3000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"natalie@example.com","password":"super-secret"}'

curl localhost:3000/api/users/me -H "Authorization: Bearer <accessToken>"

curl localhost:3000/api/products

curl -X POST localhost:3000/api/orders -H "Authorization: Bearer <accessToken>" \
  -H 'Content-Type: application/json' \
  -d '{"items":[{"productId":"10000000-0000-4000-8000-000000000001","quantity":1}]}'
```

API docs (Swagger UI): http://localhost:3000/api/docs locally, http://localhost:8080/api/docs in Docker — the contract is also committed as [`apps/api-gateway/openapi.json`](apps/api-gateway/openapi.json) (`npm run openapi:export`; CI checks it is up to date).

RabbitMQ management UI: http://localhost:15672 (login `shop` / `shop`).

## Development

```bash
npm test               # unit tests (no infrastructure needed)
npm run test:int       # integration tests: real PostgreSQL (infra:up), each test in a fresh DB
npm run test:e2e       # e2e through nginx + gateway against a running stack (AUTH_THROTTLE_LIMIT=1000 npm run stack:up); E2E_BASE_URL to override
npm run lint           # ESLint
npm run format:check   # Prettier
npm run build:all      # build every service

# Migrations: change an entity, then generate, review the SQL and register the class in database.ts
npm run migration -- orders generate AddSomething
npm run migration -- orders run      # also: create | revert | show
npm run migration -- orders check    # fails if entities and the DB schema differ
```

## Roadmap

- [x] Step 1 — monorepo skeleton, Docker infrastructure, API Gateway health check
- [x] Step 2 — users-service: registration, login, JWT
- [x] Step 3 — orders-service + `order.created` event
- [x] Step 4 — payments-service (mock) + saga
- [x] Step 5 — notifications-service (emails)
- [x] Step 6 — reliability: retries and DLQ, idempotent consumers, transactional outbox, migrations
- [x] Step 7 — Dockerfile for services, full `docker compose up` with migration jobs
- [x] Step 8 — integration tests on PostgreSQL, e2e tests on docker compose, GitHub Actions CI
