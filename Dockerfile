# TraderBoard in one container: the website, the API, and the database setup on start.
# Needs a PostgreSQL database (DATABASE_URL) and the settings listed in LAUNCH.md.

FROM node:24-bookworm-slim AS build
WORKDIR /app
RUN npm install -g pnpm@10.34.10
COPY . .
RUN pnpm install --frozen-lockfile
# The website is served at the root of the domain.
ENV NODE_ENV=production PORT=3000 BASE_PATH=/
RUN pnpm --filter @workspace/trader-behavior run build \
 && pnpm --filter @workspace/api-server run build

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000 SITE_DIR=/app/site MIGRATIONS_DIR=/app/migrations
COPY --from=build /app/artifacts/api-server/dist ./dist
COPY --from=build /app/artifacts/trader-behavior/dist/public ./site
COPY --from=build /app/lib/db/drizzle ./migrations
USER node
EXPOSE 3000
CMD ["node", "--enable-source-maps", "dist/index.mjs"]
