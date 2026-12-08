FROM node:24-alpine

RUN corepack enable

WORKDIR /app

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/web/package.json ./apps/web/

RUN pnpm install --frozen-lockfile --filter @newnews/web

COPY apps/web ./apps/web

EXPOSE 8080

CMD ["pnpm", "--filter", "@newnews/web", "dev", "--", "--host", "0.0.0.0", "--port", "8080"]
