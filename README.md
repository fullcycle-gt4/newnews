<div align="center">

# 📰 New News
### O feed de notícias auto-atualizado, moderno e de alto rendimento.

[![CI Status](https://img.shields.io/badge/CI-GitHub_Actions-2088FF?logo=github-actions&logoColor=white)](./.github/workflows/ci.yaml)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](https://www.docker.com/)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Express 5](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![Turborepo](https://img.shields.io/badge/Monorepo-Turborepo-EF4444?logo=turborepo&logoColor=white)](https://turbo.build/)
[![License MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

<p align="center">
  Uma plataforma completa para leitura de notícias com ingestão automática de conteúdo, cache em memória, interface responsiva e foco na clareza da informação.
</p>

</div>

---

## 💡 Visão de Produto

O **New News** foi projetado para resolver o ruído e a lentidão dos portais de notícias convencionais:

- **Feed Dinâmico e Contínuo:** Ingestão automática em background consumindo a Currents API.
- **Categorização Eficiente:** Artigos classificados por tópicos como Tecnologia, Games, Política, Economia e Esportes.
- **Leitura Fluida:** Busca de notícias instantânea, modo escuro/claro integrado e sistema de favoritos.
- **Arquitetura Resiliente:** Cache Redis para respostas ultrarrápidas da API e persistência confiável em PostgreSQL com Prisma.

---

## 📂 Arquitetura do Monorepo

O repositório utiliza **pnpm workspaces** e **Turborepo**, separando aplicações executáveis (`apps/`) de pacotes compartilhados (`packages/`):

```text
newnews/
├── .github/workflows/    # CI unificado com pnpm + Turborepo
├── apps/
│   ├── web/              # Aplicação SPA em React 19 + Vite (@newnews/web)
│   ├── api/              # API REST Node.js/TS + Express 5 (@newnews/api)
│   └── ingestion/        # Worker de ingestão de notícias (@newnews/ingestion)
├── packages/
│   ├── db/               # Schema Prisma único, migrations, seed e PrismaService (@newnews/db)
│   └── cache/            # Abstração e implementação Redis/NullCache (@newnews/cache)
├── infra/                # Infraestrutura como código (Render blueprint render.yaml)
├── docs/                 # Central de documentação, contratos e modelagem de dados
├── compose.yaml          # Orquestração completa via Docker Compose
├── oxlint.json           # Configuração compartilhada do oxlint
├── pnpm-workspace.yaml   # Definição dos workspaces
├── tsconfig.base.json    # Configuração base compartilhada do TypeScript
└── turbo.json            # Pipeline de build, lint e testes
```

---

## 🚀 Como Executar

### Ambiente Completo (Docker Compose)
Para subir todos os serviços (incluindo migrations e seed automáticos):

```bash
docker compose up --build
```

Acesse:
- **Aplicação Web:** [http://localhost:8080](http://localhost:8080)
- **API REST:** [http://localhost:3000](http://localhost:3000)
- **Instância Redis:** `localhost:6379`

### Desenvolvimento Local (pnpm + Turborepo)

Na raiz do repositório:

```bash
pnpm install
pnpm db:generate
pnpm dev
```

Comandos globais disponíveis:

| Comando | Descrição |
| :--- | :--- |
| `pnpm build` | Compila todos os pacotes e aplicações |
| `pnpm test` | Executa a suíte de testes de todo o monorepo |
| `pnpm lint` | Roda Oxlint em todos os workspaces |
| `pnpm format:check` | Valida formatação com Prettier |
| `pnpm db:migrate` | Executa migrations do Prisma em desenvolvimento |
| `pnpm db:seed` | Popula categorias iniciais no banco |

---

## 🛠️ DevOps, CI/CD e Infraestrutura

- **GitHub Actions ([ci.yaml](./.github/workflows/ci.yaml)):** Pipeline único para PRs e pushes em `develop` e `main`, executando `pnpm db:generate`, `pnpm turbo run lint build test` e `pnpm format:check`.
- **Deploy em Nuvem ([infra/render.yaml](./infra/render.yaml)):** Orquestra o build de produção em contêineres Docker a partir da raiz do monorepo.

---

## 📚 Central de Documentação

Para aprofundar na engenharia e nas decisões do projeto, visite a pasta [`docs/`](./docs/README.md):
- 🏛️ [Fundação e Regras de Negócio](./docs/New%20News%20-%20Documentação%20do%20Projeto.md)
- 🔌 [Especificações de Rotas e Endpoints](./docs/backend/api/news-route.md)
- 🗄️ [Modelagem de Dados e Relacionamentos (ER)](./docs/backend/er_docs/er_doc.md)
- 💻 [Arquitetura de Componentes e Estado](./docs/frontend/arquitetura.md)

---

## 👥 Autores

Desenvolvido originalmente por: **Vinícius** • **Júnior** • **Jair** • **Thais** • **João**

Licença [MIT](./LICENSE).
