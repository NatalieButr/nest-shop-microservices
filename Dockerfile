# One Dockerfile for every service of the monorepo: docker build --build-arg SERVICE=orders .
# Webpack bundles the app's own code (and @app/common) into one main.js; node_modules stay external.

ARG NODE_IMAGE=node:22-alpine

# All dependencies, for the build.
FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts

FROM deps AS build
ARG SERVICE
RUN test -n "$SERVICE" || (echo "Pass --build-arg SERVICE=<name>" && exit 1)
COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY libs libs
COPY apps apps
RUN npx nest build "$SERVICE"

# Production dependencies only: no TypeScript, Jest, ESLint in the final image.
FROM ${NODE_IMAGE} AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

FROM ${NODE_IMAGE} AS runtime
ARG SERVICE
ENV NODE_ENV=production
WORKDIR /app
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist/apps/${SERVICE}/main.js ./main.js
# Not root: a compromised process can't modify the image or bind privileged ports.
USER node
# Exec form: node is PID 1 and receives SIGTERM directly (graceful shutdown via enableShutdownHooks).
CMD ["node", "main.js"]
