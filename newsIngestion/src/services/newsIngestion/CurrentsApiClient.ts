import { env } from '../../config/env.js';

export interface CurrentsArticle {
	id?: string;
	title?: string;
	description?: string;
	url?: string;
	author?: string;
	image?: string;
	language?: string;
	category?: string[];
	source_category?: string[];
	published?: string;
}

export class CurrentsApiClient {
	private apiKey: string;
	private enabled: boolean;
	private baseUrl = 'https://api.currentsapi.services/v2/latest-news';

	constructor(apiKey: string = env.CURRENTS_API_KEY || '', enabled = env.ENABLE_CURRENTS_API) {
		this.apiKey = apiKey.trim();
		this.enabled = enabled;
		if (this.enabled && !this.apiKey) {
			console.warn('⚠️ AVISO: CURRENTS_API_KEY não está configurada no ambiente.');
		}
	}

	async fetchLatestNews(): Promise<CurrentsArticle[]> {
		if (!this.enabled || !this.apiKey) {
			return [];
		}

		try {
			const url = `${this.baseUrl}?language=pt&apiKey=${encodeURIComponent(this.apiKey)}`;
			console.log(`🔗 Requisição à Currents API: ${this.baseUrl}?language=pt`);
			const response = await fetch(url, {
				signal: AbortSignal.timeout(env.RSS_TIMEOUT_MS),
			});
			switch (response.status) {
				case 401:
					console.error('❌ Erro 401: Unauthorized - Chave da Currents API inválida ou expirada.');
					return [];
				case 429:
					console.error('❌ Erro 429: Too Many Requests - Cota da Currents API esgotada.');
					return [];
				default:
					if (!response.ok) {
						console.error(
							`❌ Erro HTTP na Currents API: ${response.status} ${response.statusText}`,
						);
						return [];
					}
			}

			const data = (await response.json()) as { news?: CurrentsArticle[] };
			return Array.isArray(data.news) ? data.news : [];
		} catch (error: unknown) {
			if (
				error instanceof Error &&
				(error.name === 'AbortError' || error.name === 'TimeoutError')
			) {
				console.error(
					`❌ Timeout: A Currents API demorou mais de ${env.RSS_TIMEOUT_MS}ms para responder.`,
				);
			} else {
				const message = error instanceof Error ? error.message : String(error);
				console.error('❌ Erro ao conectar com a Currents API:', message);
			}
			return [];
		}
	}
}
