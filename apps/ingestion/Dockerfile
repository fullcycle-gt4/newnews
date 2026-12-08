FROM node:24-alpine

RUN corepack enable

WORKDIR /app

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml turbo.json ./
COPY packages/db/package.json packages/db/tsconfig.json packages/db/prisma.config.ts ./packages/db/
COPY packages/db/prisma ./packages/db/prisma
COPY packages/cache/package.json packages/cache/tsconfig.json ./packages/cache/
COPY packages/shared/package.json packages/shared/tsconfig.json ./packages/shared/
COPY apps/ingestion/package.json apps/ingestion/tsconfig.json ./apps/ingestion/

RUN pnpm install --frozen-lockfile

COPY packages ./packages
COPY apps/ingestion ./apps/ingestion

RUN pnpm --filter @newnews/db db:generate \
	&& pnpm turbo run build --filter=@newnews/ingestion^...

CMD ["pnpm", "--filter", "@newnews/ingestion", "dev"]
