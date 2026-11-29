# syntax=docker/dockerfile:1
#
# Bol ke Order in Docker. docker-compose.yml builds two targets from this file:
#   seed  loads the catalogue, past orders and demo logins into the local database
#   app   the production server, on port 3000
#
# Run everything with:  docker compose up --build

# Dependencies, shared by both targets.
FROM node:24-slim AS deps
WORKDIR /app
# CI=true makes the git-hook installer (the "prepare" script) skip itself.
ENV CI=true
COPY package.json package-lock.json ./
COPY .husky/install.mjs .husky/install.mjs
RUN npm ci --no-audit --no-fund

# Seed scripts, run once per start by the "seed" service.
FROM deps AS seed
COPY scripts ./scripts
COPY domain ./domain
COPY lib/auth/password.mjs ./lib/auth/password.mjs
CMD ["sh", "-c", "node scripts/seed-catalogue.mjs && node scripts/seed-orders.mjs && node scripts/seed-accounts.mjs"]

# The production build. No keys are needed to build.
FROM deps AS build
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1 BUILD_STANDALONE=1
# public/ is not in git while it is empty, and the app stage copies it.
RUN mkdir -p public && npm run build

# The server: Next.js's self-contained output and nothing else.
FROM node:24-slim AS app
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --chown=node:node docker/start.mjs ./docker/start.mjs
USER node
EXPOSE 3000
CMD ["node", "docker/start.mjs"]
