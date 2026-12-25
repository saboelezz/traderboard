# TraderBoard in one container: the website, the API, and the database setup on start.
# The Python server (artifacts/api-python) answers visitors. It starts the older Node server beside it and
# passes on what has not moved to Python yet.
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

FROM python:3.12-slim-bookworm
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates libstdc++6 && rm -rf /var/lib/apt/lists/*
COPY --from=build /usr/local/bin/node /usr/local/bin/node
COPY artifacts/api-python/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
ENV NODE_ENV=production PORT=3000 SITE_DIR=/app/site MIGRATIONS_DIR=/app/migrations \
    PYTHONPATH=/app/python PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 OPENBLAS_NUM_THREADS=1 \
    OLD_SERVER=http://127.0.0.1:3901 OLD_SERVER_CMD="node --enable-source-maps dist/index.mjs"
COPY artifacts/api-python/traderboard ./python/traderboard
COPY --from=build /app/artifacts/api-server/dist ./dist
COPY --from=build /app/artifacts/trader-behavior/dist/public ./site
COPY --from=build /app/lib/db/drizzle ./migrations
RUN useradd --create-home app
USER app
EXPOSE 3000
CMD ["python", "-m", "traderboard"]
