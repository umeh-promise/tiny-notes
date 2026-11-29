FROM oven/bun:1.4.2 AS dependencies

WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

FROM dependencies AS builder

COPY . .
RUN mkdir -p public && bun run build

FROM oven/bun:1.4.2 AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/next.config.ts ./next.config.ts
COPY --from=builder /app/migrations ./migrations
COPY --from=builder /app/scripts/migrate.ts ./scripts/migrate.ts

EXPOSE 3000

CMD ["sh", "-c", "bun run db:migrate && exec bun run start"]
