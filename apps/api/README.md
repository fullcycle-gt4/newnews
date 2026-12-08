# Backend — New News

API backend do New News, construída com **Node.js + Express 5 + TypeScript + Prisma + PostgreSQL + Redis + Zod**, seguindo os princípios de **Programação Orientada a Objetos (POO)**.

As notícias exibidas no app são coletadas automaticamente pelo serviço dedicado `newsIngestion/` a partir da **[Currents API](https://currentsapi.services/)**, armazenadas no PostgreSQL e cacheadas no Redis.

---

## 🚀 Primeiros Passos

Na pasta `backend/`, instale as dependências:

```bash
npm install
```

Crie o arquivo `.env` com base no `.env.example`:

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/newnews?schema=public"
PORT=3000
USE_REDIS=true
REDIS_URL="redis://localhost:6379"
```

> **Sem Redis local?** Você pode definir `USE_REDIS=false` para utilizar o provedor de cache nulo em memória durante testes simples.

Gere o Prisma Client, aplique as migrações e popule o banco com as categorias iniciais:

```bash
npm run db:generate
npm run db:migrate
npm run db:seed
```

Inicie o servidor da API:

```bash
npm run dev
```

A API estará disponível em `http://localhost:3000`.

O serviço de ingestão de notícias roda de forma independente na pasta `newsIngestion/`.

---

## 🧰 Scripts Disponíveis

| Script                      | O que faz                                                             |
| :-------------------------- | :-------------------------------------------------------------------- |
| `npm run dev`               | Inicia a API em modo de desenvolvimento com hot-reload (`tsx watch`). |
| `npm run build`             | Compila o TypeScript para JavaScript em `dist/`.                      |
| `npm start`                 | Executa o servidor HTTP compilado em produção.                        |
| `npm test`                  | Executa os testes unitários via Jest.                                 |
| `npm run lint`              | Analisa problemas no código com Oxlint.                               |
| `npm run format`            | Formata o código com Prettier.                                        |
| `npm run format:check`      | Verifica a formatação do código com Prettier.                         |
| `npm run db:generate`       | Gera o cliente tipado do Prisma.                                      |
| `npm run db:migrate`        | Cria e aplica migrações no PostgreSQL em desenvolvimento.             |
| `npm run db:migrate:deploy` | Aplica migrações pendentes no PostgreSQL.                             |
| `npm run db:seed`           | Executa o script de seed de categorias (`prisma/seed.ts`).            |
| `npm run db:studio`         | Abre a interface visual do Prisma Studio no navegador.                |

---

## 🛠️ Stack Tecnológica

| Camada                | Tecnologia                                        |
| :-------------------- | :------------------------------------------------ |
| **Runtime**           | Node.js 20+                                       |
| **Framework HTTP**    | Express 5                                         |
| **Linguagem**         | TypeScript                                        |
| **ORM**               | Prisma 7 (com driver `@prisma/adapter-pg` / `pg`) |
| **Banco de Dados**    | PostgreSQL                                        |
| **Cache**             | Redis (`ioredis`)                                 |
| **Validação**         | Zod                                               |
| **Fonte de Notícias** | Currents API                                      |

---

## ⚙️ Variáveis de Ambiente

| Variável       | Padrão                                                                | Descrição                                                                  |
| :------------- | :-------------------------------------------------------------------- | :------------------------------------------------------------------------- |
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5432/newnews?schema=public` | URL de conexão com o banco PostgreSQL.                                     |
| `PORT`         | `3000`                                                                | Porta onde o servidor HTTP escuta requisições.                             |
| `USE_REDIS`    | `true`                                                                | Define se o cache Redis deve ser utilizado (`true`) ou ignorado (`false`). |
| `REDIS_URL`    | `redis://localhost:6379`                                              | URL de conexão com a instância do Redis.                                   |

---

## 🔌 Rotas Ativas da API

Todas as rotas utilizam o prefixo `/api` (com exceção da raiz `/` que exibe uma página informativa).

| Método | Rota                    | Descrição                                                                                 |
| :----- | :---------------------- | :---------------------------------------------------------------------------------------- |
| `GET`  | `/`                     | Página HTML informativa de boas-vindas da API.                                            |
| `GET`  | `/api/health`           | Verificação de status e disponibilidade do serviço.                                       |
| `GET`  | `/api/categories`       | Lista todas as categorias cadastradas.                                                    |
| `GET`  | `/api/categories/:id`   | Retorna uma categoria específica pelo seu UUID.                                           |
| `GET`  | `/api/news`             | Lista notícias com suporte a filtros (`query`, `category`) e paginação (`page`, `limit`). |
| `GET`  | `/api/news/search`      | Alias alternativo de busca textual para `/api/news`.                                      |
| `GET`  | `/api/news/:id`         | Retorna uma notícia específica pelo seu UUID.                                             |
| `GET`  | `/api/news/:id/related` | Retorna notícias relacionadas da mesma categoria (parâmetro `limit`).                     |

---

## 📂 Estrutura de Pastas

```text
backend/
├── prisma/
│   ├── migrations/            # Histórico de migrações do banco
│   ├── schema.prisma          # Definição dos models (Category, News)
│   └── seed.ts                # Script de inserção inicial de categorias
│
├── src/
│   ├── config/                # Validação de variáveis de ambiente com Zod (env.ts)
│   ├── controllers/           # Orquestração HTTP (NewsController, CategoryController)
│   ├── mappers/               # Conversores Prisma -> Entidades de Domínio
│   ├── models/entities/       # Classes das entidades de domínio (News, Category)
│   ├── queries/               # Normalização e validação de query params
│   ├── routes/                # Classes de rotas do Express (NewsRouter, CategoryRouter, HealthRouter, IndexRouter)
│   ├── services/              # Camada de negócio e acesso a dados (NewsService, CategoryService, PrismaService)
│   │   └── cache/             # Provedores de cache (RedisCacheProvider, NullCacheProvider)
│   ├── app.ts                 # Configuração do Express, middlewares e tratamento global de erros
│   └── server.ts              # Ponto de entrada do servidor HTTP
│
├── .env.example
├── package.json
├── prisma.config.ts
└── tsconfig.json
```

---

## 📖 Especificações Detalhadas e Diagramas

Para consultar os contratos detalhados de requisição/resposta, modelo relacional completo e diagramas de fluxo, consulte a documentação oficial:

- 📑 **[Contratos de API (`docs/backend/api/`)](../docs/backend/api/news-route.md)**
- 🗄️ **[Modelo de Dados Relacional](../docs/backend/er_docs/er_doc.md)**
- 📰 **[Pipeline de Ingestão de Notícias](../docs/backend/news-collection/news-collection.md)**
- 🛠️ **[Guia para Adicionar Novas Rotas e Seeds](../docs/backend/Criacao_de_rotas_e_seeds.md)**
