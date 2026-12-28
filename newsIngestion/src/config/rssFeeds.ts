export interface RssFeedConfig {
	name: string;
	url: string;
	sourceLabel?: string;
	defaultCategory?: string;
	language?: string;
	timeoutMs?: number;
	enabled?: boolean;
}

export const RSS_FEEDS: readonly RssFeedConfig[] = [
	// G1
	{
		name: 'g1-geral',
		url: 'https://g1.globo.com/rss/g1/',
		sourceLabel: 'g1.globo.com',
		defaultCategory: 'general',
	},
	{
		name: 'g1-politica',
		url: 'https://g1.globo.com/rss/g1/politica/',
		sourceLabel: 'g1.globo.com',
		defaultCategory: 'politics_government',
	},
	{
		name: 'g1-economia',
		url: 'https://g1.globo.com/rss/g1/economia/',
		sourceLabel: 'g1.globo.com',
		defaultCategory: 'economy_business_finance',
	},
	{
		name: 'g1-mundo',
		url: 'https://g1.globo.com/rss/g1/mundo/',
		sourceLabel: 'g1.globo.com',
		defaultCategory: 'general',
	},
	{
		name: 'g1-tecnologia',
		url: 'https://g1.globo.com/rss/g1/tecnologia/',
		sourceLabel: 'g1.globo.com',
		defaultCategory: 'science_technology',
	},

	// Metrópoles
	{
		name: 'metropoles-geral',
		url: 'https://www.metropoles.com/feed',
		sourceLabel: 'metropoles.com',
		defaultCategory: 'general',
	},

	// Folha de S.Paulo
	{
		name: 'folha-emcimadahora',
		url: 'https://feeds.folha.uol.com.br/emcimadahora/rss091.xml',
		sourceLabel: 'folha.uol.com.br',
		defaultCategory: 'general',
	},
	{
		name: 'folha-poder',
		url: 'https://feeds.folha.uol.com.br/poder/rss091.xml',
		sourceLabel: 'folha.uol.com.br',
		defaultCategory: 'politics_government',
	},
	{
		name: 'folha-mercado',
		url: 'https://feeds.folha.uol.com.br/mercado/rss091.xml',
		sourceLabel: 'folha.uol.com.br',
		defaultCategory: 'economy_business_finance',
	},
	{
		name: 'folha-mundo',
		url: 'https://feeds.folha.uol.com.br/mundo/rss091.xml',
		sourceLabel: 'folha.uol.com.br',
		defaultCategory: 'general',
	},
	{
		name: 'folha-tec',
		url: 'https://feeds.folha.uol.com.br/tec/rss091.xml',
		sourceLabel: 'folha.uol.com.br',
		defaultCategory: 'science_technology',
	},
	{
		name: 'folha-esporte',
		url: 'https://feeds.folha.uol.com.br/esporte/rss091.xml',
		sourceLabel: 'folha.uol.com.br',
		defaultCategory: 'sport',
	},
	{
		name: 'folha-ciencia',
		url: 'https://feeds.folha.uol.com.br/ciencia/rss091.xml',
		sourceLabel: 'folha.uol.com.br',
		defaultCategory: 'science_technology',
	},
	{
		name: 'folha-ilustrada',
		url: 'https://feeds.folha.uol.com.br/ilustrada/rss091.xml',
		sourceLabel: 'folha.uol.com.br',
		defaultCategory: 'arts_culture_entertainment',
	},

	// Agência Brasil (EBC)
	{
		name: 'agencia-brasil-ultimas',
		url: 'https://agenciabrasil.ebc.com.br/rss/ultimasnoticias/feed.xml',
		sourceLabel: 'agenciabrasil.ebc.com.br',
		defaultCategory: 'general',
	},
	{
		name: 'agencia-brasil-politica',
		url: 'https://agenciabrasil.ebc.com.br/rss/politica/feed.xml',
		sourceLabel: 'agenciabrasil.ebc.com.br',
		defaultCategory: 'politics_government',
	},
	{
		name: 'agencia-brasil-economia',
		url: 'https://agenciabrasil.ebc.com.br/rss/economia/feed.xml',
		sourceLabel: 'agenciabrasil.ebc.com.br',
		defaultCategory: 'economy_business_finance',
	},
	{
		name: 'agencia-brasil-saude',
		url: 'https://agenciabrasil.ebc.com.br/rss/saude/feed.xml',
		sourceLabel: 'agenciabrasil.ebc.com.br',
		defaultCategory: 'health_medicine',
	},
	{
		name: 'agencia-brasil-justica',
		url: 'https://agenciabrasil.ebc.com.br/rss/justica/feed.xml',
		sourceLabel: 'agenciabrasil.ebc.com.br',
		defaultCategory: 'crime_law_justice',
	},
	{
		name: 'agencia-brasil-internacional',
		url: 'https://agenciabrasil.ebc.com.br/rss/internacional/feed.xml',
		sourceLabel: 'agenciabrasil.ebc.com.br',
		defaultCategory: 'general',
	},
	{
		name: 'agencia-brasil-geral',
		url: 'https://agenciabrasil.ebc.com.br/rss/geral/feed.xml',
		sourceLabel: 'agenciabrasil.ebc.com.br',
		defaultCategory: 'society',
	},

	// Gazeta do Povo
	{
		name: 'gazeta-ultimas',
		url: 'https://www.gazetadopovo.com.br/feed/rss/ultimas-noticias.xml',
		sourceLabel: 'gazetadopovo.com.br',
		defaultCategory: 'general',
	},
	{
		name: 'gazeta-economia',
		url: 'https://www.gazetadopovo.com.br/feed/rss/economia.xml',
		sourceLabel: 'gazetadopovo.com.br',
		defaultCategory: 'economy_business_finance',
	},
	{
		name: 'gazeta-republica',
		url: 'https://www.gazetadopovo.com.br/feed/rss/republica.xml',
		sourceLabel: 'gazetadopovo.com.br',
		defaultCategory: 'politics_government',
	},
];
