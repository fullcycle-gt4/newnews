import { News } from '../../models/entities/News.js';
import { QueryOptions } from '../../queries/QueryOptions.js';

export interface INewsService {
  getNews(queryOptions: QueryOptions, userId?: string): Promise<News[]>;
  getNewsById(queryOptions: QueryOptions): Promise<News | null>;
  getRelatedNews(queryOptions: QueryOptions): Promise<News[] | null>;
}
