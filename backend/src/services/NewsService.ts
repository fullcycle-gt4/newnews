import { QueryOptions } from '../queries/QueryOptions.js';
import { PrismaService } from './PrismaService.js';
import type { CacheProvider } from './cache/CacheProvider.js';
import { createCacheProvider } from './cache/createCacheProvider.js';
import { INewsService } from './interfaces/INewsService.js';
import { News } from '../models/entities/News.js';
import { NewsMapper } from '../mappers/NewsMapper.js';
import { NewsRerankService, type NewsCandidate } from './recommendation/NewsRerankService.js';

export class NewsService implements INewsService {
  private static readonly CANDIDATE_WINDOW_SIZE = 200;
  private static readonly CANDIDATES_CACHE_TTL_SECONDS = 180;

  public constructor(
    private readonly prisma: PrismaService = PrismaService.getInstance(),
    private readonly cache: CacheProvider = createCacheProvider(),
    private readonly rerankService: NewsRerankService = new NewsRerankService(),
  ) {}

  public async getNews(queryOptions: QueryOptions, userId?: string): Promise<News[]> {
    const page = queryOptions.page && queryOptions.page > 0 ? queryOptions.page : 1;
    const limit = queryOptions.limit && queryOptions.limit > 0 ? queryOptions.limit : 10;
    const query = queryOptions.query?.trim() || undefined;
    const category = queryOptions.category?.trim() || undefined;
    const offset = (page - 1) * limit;

    const baseWhere = {
      ...(query && {
        OR: [
          { title: { contains: query, mode: 'insensitive' as const } },
          { description: { contains: query, mode: 'insensitive' as const } },
        ],
      }),
      ...(category && {
        category: {
          is: {
            name: category,
          },
        },
      }),
    };

    const cacheKey = `news:candidates:q:${encodeURIComponent(
      query?.toLowerCase() || 'all',
    )}:cat:${encodeURIComponent(category || 'all')}`;

    const candidates = await this.loadCandidates(baseWhere, cacheKey);
    if (candidates.length === 0) {
      return [];
    }

    const userContext = userId
      ? await this.rerankService.loadUserContext(
          this.prisma,
          userId,
          candidates.map((candidate) => candidate.news.id),
        )
      : undefined;

    if (candidates.length === NewsService.CANDIDATE_WINDOW_SIZE && offset >= candidates.length) {
      const overflowRows = await this.prisma.news.findMany({
        skip: offset,
        take: limit,
        where: {
          ...baseWhere,
          ...(userId &&
            userContext &&
            !userContext.showReadArticles && {
              read_articles: { none: { user_id: userId } },
            }),
        },
        orderBy: { published_at: 'desc' },
      });

      return overflowRows.map(NewsMapper.fromPrisma);
    }

    const ranked = this.rerankService.rerank(
      candidates,
      userContext,
      undefined,
      offset + limit,
    );

    return ranked.slice(offset, offset + limit);
  }

  private async loadCandidates(
    where: Record<string, unknown>,
    cacheKey: string,
  ): Promise<NewsCandidate[]> {
    const cachedCandidates = await this.cache.get<NewsCandidate[]>(cacheKey);
    if (cachedCandidates) {
      return cachedCandidates;
    }

    const rows = await this.prisma.news.findMany({
      take: NewsService.CANDIDATE_WINDOW_SIZE,
      where,
      orderBy: { published_at: 'desc' },
      include: {
        _count: {
          select: {
            bookmarks: true,
            read_articles: true,
          },
        },
      },
    });

    const candidates: NewsCandidate[] = rows.map((row) => ({
      news: NewsMapper.fromPrisma(row),
      bookmarkCount: row._count.bookmarks,
      readCount: row._count.read_articles,
    }));

    await this.cache.set(cacheKey, candidates, NewsService.CANDIDATES_CACHE_TTL_SECONDS);
    return candidates;
  }

  public async getNewsById(queryOptions: QueryOptions): Promise<News | null> {
    const id = queryOptions.id?.trim();
    if (!id) {
      return null;
    }

    const cacheKey = `news:${id}`;
    const cachedNews = await this.cache.get<News>(cacheKey);
    if (cachedNews) {
      return cachedNews;
    }

    const news = await this.prisma.news.findUnique({
      where: { id },
    });
    if (!news) {
      return null;
    }

    const mappedNews = NewsMapper.fromPrisma(news);
    await this.cache.set(cacheKey, mappedNews, 300);
    return mappedNews;
  }

  public async getRelatedNews(queryOptions: QueryOptions): Promise<News[] | null> {
    const id = queryOptions.id?.trim();
    if (!id) {
      return null;
    }

    const limit = queryOptions.limit && queryOptions.limit > 0 ? queryOptions.limit : 4;
    const cacheKey = `news:${id}:related:limit:${limit}`;
    const cachedNews = await this.cache.get<News[]>(cacheKey);
    if (cachedNews) {
      return cachedNews;
    }

    const currentNews = await this.prisma.news.findUnique({
      where: { id },
      select: { id: true, category_id: true },
    });
    if (!currentNews) {
      return null;
    }

    const relatedNews = await this.prisma.news.findMany({
      where: {
        category_id: currentNews.category_id,
        id: { not: currentNews.id },
      },
      take: limit,
      orderBy: { published_at: 'desc' },
    });
    const mappedNews = relatedNews.map(NewsMapper.fromPrisma);
    await this.cache.set(cacheKey, mappedNews, 300);
    return mappedNews;
  }
}
