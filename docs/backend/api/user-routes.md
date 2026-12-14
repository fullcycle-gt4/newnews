# Rotas de dados do usuário

Todas as rotas abaixo exigem a sessão autenticada no cookie `HttpOnly` emitido por `/api/auth/login` ou `/api/auth/register`. O usuário é sempre obtido da sessão; `user_id` enviado no corpo da requisição não é usado para definir propriedade.

## Perfil

- `GET /api/user/profile`: retorna `{ success, data: { user } }`.
- `PATCH /api/user/profile`: atualiza parcialmente `name`, `email` e/ou `avatar`.

Exemplo:

```json
{ "name": "Novo nome", "email": "novo@example.com" }
```

E-mail já cadastrado retorna `409`; campos inválidos retornam `400`.

## Preferências e categorias seguidas

- `GET /api/user/preferences`: retorna `preferences`, todas as `categories` e os `followedCategoryIds`.
- `PATCH /api/user/preferences`: atualiza parcialmente as preferências `emailNotifications`, `breakingNews`, `compactView`, `showReadArticles` e `theme` (`light` ou `dark`). A lista opcional `categoryIds` substitui as categorias seguidas.

```json
{
  "compactView": true,
  "theme": "dark",
  "categoryIds": ["a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11"]
}
```

Os campos de preferências e as categorias são gravados em uma transação. IDs de categoria inexistentes retornam `400`.

## Favoritos

- `GET /api/user/bookmarks`: retorna `ids` e os artigos favoritos em `articles`.
- `POST /api/user/bookmarks/:newsId`: salva a notícia; repetir a chamada não duplica o favorito.
- `DELETE /api/user/bookmarks/:newsId`: remove o favorito; remover um ID não salvo é seguro.

## Histórico de leitura

- `GET /api/user/read-articles`: retorna `ids` e os artigos lidos, incluindo `read_at`.
- `POST /api/user/read-articles/:newsId`: registra a leitura e atualiza `read_at` se o artigo já estiver no histórico.

Favoritos e histórico referenciam notícias existentes; notícia inexistente retorna `404`. As chaves compostas por usuário e notícia impedem registros duplicados.
