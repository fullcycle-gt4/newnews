# ==============================================================================
# Stage 1: dev — Development with hot reload (docker build --target dev)
# ==============================================================================
FROM node:24-alpine AS dev

WORKDIR /app

COPY package*.json ./
RUN --mount=type=cache,target=/root/.npm npm ci

COPY prisma ./prisma
COPY prisma.config.ts ./prisma.config.ts
RUN npx prisma generate

COPY . .

CMD ["./node_modules/.bin/tsx", "watch", "src/worker.ts"]

# ==============================================================================
# Stage 2: prod — Production (docker build --target prod, also the default)
# ==============================================================================
FROM node:24-alpine AS prod

WORKDIR /app

COPY package*.json ./
RUN --mount=type=cache,target=/root/.npm npm ci

COPY prisma ./prisma
COPY prisma.config.ts ./prisma.config.ts
RUN npx prisma generate

COPY --chown=node:node . .
RUN npm run build \
	&& npm prune --omit=dev \
	&& npm cache clean --force

ENV NODE_ENV=production
USER node

CMD ["node", "dist/src/worker.js"]
