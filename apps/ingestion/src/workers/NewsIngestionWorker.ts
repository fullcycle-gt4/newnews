import { NewsIngestionPipeline } from '../services/newsIngestion/NewsIngestionPipeline.js';
import { type CacheProvider, createCacheProvider } from '@newnews/cache';
import { env } from '../config/env.js';

export const NEWS_INGESTION_INTERVAL_MS = 60 * 60 * 1000;

export interface NewsIngestionExecutor {
	execute(): Promise<void>;
}

export class NewsIngestionWorker {
	private ingestionTimer?: ReturnType<typeof setInterval>;
	private isRunning = false;

	constructor(
		private readonly pipeline: NewsIngestionExecutor = new NewsIngestionPipeline(),
		private readonly intervalMs: number = NEWS_INGESTION_INTERVAL_MS,
	) {}

	public start(): void {
		if (this.ingestionTimer) {
			return;
		}

		void this.run();
		this.ingestionTimer = setInterval(() => {
			void this.run();
		}, this.intervalMs);

		console.log(
			`⏱️  Ingestão de notícias agendada para rodar a cada ${this.intervalMs / 60_000} minutos.`,
		);
	}

	public stop(): void {
		if (!this.ingestionTimer) {
			return;
		}

		clearInterval(this.ingestionTimer);
		this.ingestionTimer = undefined;
	}

	private async run(): Promise<void> {
		if (this.isRunning) {
			return;
		}

		this.isRunning = true;
		try {
			await this.pipeline.execute();
		} catch (error) {
			console.error('❌ Erro na ingestão de notícias:', error);
		} finally {
			this.isRunning = false;
		}
	}
}

export function createNewsIngestionWorker(
	cache: CacheProvider = createCacheProvider(env),
): NewsIngestionWorker {
	return new NewsIngestionWorker(new NewsIngestionPipeline(cache));
}
