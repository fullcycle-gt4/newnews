# AGENTS.md — News Ingestion Worker (`newsIngestion/`)

Standalone worker built with **TypeScript 7 + Prisma 7 (`@prisma/adapter-pg`) + PostgreSQL 17 + Redis 8 (`ioredis`) + `fast-xml-parser`**. Periodically fetches news from RSS feeds and the Currents API, normalizes/validates/deduplicates items, persists them to PostgreSQL, and invalidates Redis cache. Part of the New News monorepo.

---

## 1. Architecture & Pipeline

```text
NewsExtractor[] (RSS + Currents API → ExtractionResult<SourceItem>)
      │  runWithConcurrency (RSS_CONCURRENCY) + global timeout (INGESTION_TIMEOUT_MS)
      ▼
NewsTransformer (canonical/AMP URL, batch dedup by URL and title+window, fallbacks) → NewsValidator (Zod)
      │
      ▼
NewsRepository (loader: DB dedup + createMany skipDuplicates in PostgreSQL)
      │
      ▼
CacheProvider.delByPattern('news:candidates:*')
```

- **ESM with `.js` imports:** matches the backend (`"type": "module"` + `.js` extensions on relative TS imports; `moduleNameMapper` in Jest).
- **Embedded health server:** `src/worker.ts` starts a minimal HTTP server (`GET /health` → `200 {"status":"ok","service":"news-ingestion"}`) for Render/orchestrator healthchecks and shuts down gracefully on `SIGINT`/`SIGTERM` (stops timer, closes HTTP server, disconnects Redis and Prisma).
- **Own Prisma Client:** generated in `newsIngestion/generated/prisma` from `newsIngestion/prisma/schema.prisma` (mirror of the backend schema; **no migrations here**).

---

## 2. Directory Map

```text
newsIngestion/
├── prisma/schema.prisma          # Mirror of backend/prisma/schema.prisma (no migrations)
├── src/
│   ├── worker.ts                 # Entrypoint: health server, NewsIngestor loop, and graceful shutdown
│   ├── NewsIngestor.ts           # Cycle orchestrator (isRunning lock, concurrency, stats, cache)
│   ├── config/
│   │   ├── env.ts                # Zod validation for env vars + DEFAULT_NEWS_IMAGE_URL
│   │   └── rssFeeds.ts           # Configured RSS feeds list
│   ├── infra/
│   │   ├── prisma.ts             # PrismaClient instance (@prisma/adapter-pg)
│   │   └── cache.ts              # CacheProvider (RedisCacheProvider / nullCacheProvider)
│   └── pipeline/
│       ├── categories.ts         # Canonical slugs (SYSTEM_CATEGORY_SLUGS) and PT/EN aliases
│       ├── helpers.ts            # Utilities (runWithConcurrency, HTML cleanup, URL, dates)
│       ├── extractors/
│       │   ├── NewsExtractor.ts         # Abstract NewsExtractor, SourceItem, ExtractionResult, NormalizedNews
│       │   ├── index.ts                 # createNewsExtractors(config) factory
│       │   ├── RssNewsExtractor.ts      # RSS/Atom parser (fast-xml-parser, charset detection, striptags)
│       │   └── CurrentsNewsExtractor.ts # Currents API HTTP client (requires CURRENTS_API_KEY)
│       ├── transformers/
│       │   ├── NewsValidator.ts         # Zod schema and NormalizedNews validation
│       │   └── NewsTransformer.ts       # Normalization (SourceItem → NormalizedNews), AMP, fallbacks, batch dedup
│       └── loaders/
│           └── NewsRepository.ts        # Batch persistence to PostgreSQL (DB dedup)
└── tests/                        # Jest test suite (@swc/jest, mirrors src/)
    ├── NewsIngestor.test.ts
    ├── infra/
    │   └── cache.test.ts
    ├── mocks/
    │   └── news.mock.ts
    └── pipeline/
        ├── categories.test.ts
        ├── helpers.test.ts
        ├── extractors/
        │   ├── CurrentsNewsExtractor.test.ts
        │   └── RssNewsExtractor.test.ts
        ├── loaders/
        │   └── NewsRepository.test.ts
        └── transformers/
            ├── NewsTransformer.test.ts
            └── NewsValidator.test.ts
```

---

## 3. Environment Variables (`src/config/env.ts`)

| Variable | Default | Description |
| :--- | :--- | :--- |
| `DATABASE_URL` | required | PostgreSQL connection string |
| `PORT` | `10000` | Port for the `/health` endpoint |
| `USE_REDIS` | `true` | Any value other than `false/0/no/off` enables Redis |
| `REDIS_URL` | `redis://localhost:6379` | Redis URL |
| `CURRENTS_API_KEY` | optional | Currents API key (disables source when missing) |
| `ENABLE_CURRENTS_API` | `true` | Enables/disables `CurrentsNewsExtractor` |
| `ENABLE_RSS_SOURCES` | `true` | Enables/disables feeds in `rssFeeds.ts` |
| `RSS_TIMEOUT_MS` | `8000` | HTTP timeout per source (1000–60000 ms) |
| `RSS_CONCURRENCY` | `3` | Fetch concurrency (1–10) |
| `INGESTION_TIMEOUT_MS` | `120000` | Maximum global timeout per cycle (5000–300000 ms) |
| `INGESTION_INTERVAL_MS` | `3600000` | Interval between cycles (min. 60000 ms; default 1h) |

---

## 4. Commands

```bash
npm run dev              # tsx watch src/worker.ts
npm run build            # tsc -p tsconfig.build.json
npm start                # node dist/src/worker.js
npm test                 # jest (@swc/jest, inline config in package.json)
npm run lint             # biome lint src
npm run format           # biome format --write src
npm run format:check     # biome format src
npm run check            # biome check src
npm run db:generate      # prisma generate
```

---

## 5. How to Extend

- **New RSS feed:** add an entry to `src/config/rssFeeds.ts` (`createNewsExtractors()` loads it automatically).
- **New news source:** extend `NewsExtractor` (`src/pipeline/extractors/NewsExtractor.ts`) returning `Promise<ExtractionResult>` (`{ ok, items, status?, error? }`) with `SourceItem[]`, and register it in `src/pipeline/extractors/index.ts`.
- **New category alias:** map it in `CATEGORY_ALIASES` inside `src/pipeline/categories.ts`, ensuring the target exists in `SYSTEM_CATEGORY_SLUGS` and in the backend seed.

---

## 6. Known Pitfalls

- **Cache invalidation:** `NewsIngestor.ts` invalidates `news:candidates:*`, aligned with backend `NewsService.ts` (`news:candidates:q:...`), and `src/infra/cache.ts` runs fail-open (`lazyConnect: true`, `maxRetriesPerRequest: 1`, `try/catch`).
- **Multi-stage Dockerfile:** `newsIngestion/Dockerfile` defines `dev` and `prod` (default) stages. `infra/render.yaml` points to `./Dockerfile` and `compose.yaml` targets `dev` with a `/health` check on port `10000`.
- **No migrations:** never run `prisma migrate` here — edit `backend/prisma/schema.prisma`, generate the migration in the backend, mirror the schema here, and run `npm run db:generate`.

---

## 7. Maintenance Rules

- **Max file length:** keep every file at or under **250 lines**.
- **Keep this file updated:** whenever structure, scripts, environment variables, or conventions change, update `AGENTS.md` in the same change.
