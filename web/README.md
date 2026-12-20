# Web

Angular storefront for the Nest Shop API: catalog, cart, checkout, orders, sign-in. Standalone and
zoneless; specs and designs are in [`../specs`](../specs).

```bash
npm install
npm start               # http://localhost:4200, /api proxied to the gateway on :3000 (proxy.conf.json)
npm test                # unit tests (Vitest)
npm run lint            # ESLint, incl. layer boundaries (features → core → shared → api)
npm run format:check
npm run api:generate    # regenerate src/app/api from ../apps/api-gateway/openapi.json
npm run e2e             # Playwright against the Docker stack (E2E_WEB_URL, default :8080)
```

In Docker (`npm run stack:up` in the repository root) nginx serves the built app on :8080 and
proxies `/api` to the gateway, so the session cookie works without CORS.

`src/app`: `features/` (lazy routes) → `core/` (app-wide state, auth) → `shared/` (UI, helpers)
→ `api/` (generated, committed; CI fails on drift). Spec helpers live in `src/testing/`.
