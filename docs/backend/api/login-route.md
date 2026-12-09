# Rota de Login: `POST /api/auth/login`

Autentica um usuário cadastrado mediante e-mail e senha, definindo o cookie `HttpOnly` de sessão (`session` / `__Host-session`) e retornando os dados públicos do usuário.

- **Método:** `POST`
- **Rota:** `/api/auth/login`
- **Autenticação:** Não necessária
- **Rate Limit:** `20` req / 15 min por IP e `10` req / 15 min por IP + e-mail

---

## 1. Parâmetros do Corpo da Requisição (Body JSON)

| Campo | Tipo | Obrigatório | Regras |
| :--- | :--- | :--- | :--- |
| `email` | `string` | Sim | Formato de e-mail válido (normalizado para minúsculas). |
| `password` | `string` | Sim | `8` a `128` caracteres. |

### Exemplo com cURL
```bash
curl -i -c cookies.txt -X POST http://localhost:8080/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "usuario@exemplo.com",
    "password": "SenhaSegura123!"
  }'
```

---

## 2. Resposta de Sucesso (`200 OK`)

Define o cookie `HttpOnly` (`SameSite=Lax`):
- `session` (ou `__Host-session` em produção), `Path=/`, `Max-Age=604800` (`7d`, com sliding expiration).

```json
{
  "success": true,
  "data": {
    "user": {
      "id": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
      "name": "Nome do Usuário",
      "email": "usuario@exemplo.com",
      "avatar": null
    }
  }
}
```

---

## 3. Respostas de Erro

- **`400 Bad Request`**: Dados ausentes ou formato inválido (`{ "success": false, "error": "..." }`).
- **`401 Unauthorized`**: Senha incorreta (`"Senha incorreta"`).
- **`403 Forbidden`**: Requisição `cross-site` ou `Origin` não permitido (CSRF).
- **`404 Not Found`**: E-mail não cadastrado (`"Nenhuma conta encontrada com este e-mail"`).
- **`429 Too Many Requests`**: Limite de tentativas excedido.

---

## 4. Fluxograma Conceitual da Rota

<img src="diagrams/login-diagram.svg" height="800">
