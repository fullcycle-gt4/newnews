# Rota de Cadastro de Usuário: `POST /api/auth/register`

Cria uma nova conta de usuário no sistema com hash `argon2id` protegido por semáforo de concorrência, realiza auto-login definindo os cookies `HttpOnly` e retorna os dados públicos do usuário.

- **Método:** `POST`
- **Rota:** `/api/auth/register`
- **Autenticação:** Não necessária
- **Rate Limit:** `10` req / hora por IP

---

## 1. Parâmetros do Corpo da Requisição (Body JSON)

| Campo | Tipo | Obrigatório | Regras |
| :--- | :--- | :--- | :--- |
| `name` | `string` | Sim | `2` a `100` caracteres (`trim`). |
| `email` | `string` | Sim | E-mail válido e único (normalizado para minúsculas). |
| `password` | `string` | Sim | `8` a `128` caracteres. |

### Exemplo com cURL
```bash
curl -i -c cookies.txt -X POST http://localhost:8080/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Nome do Usuário",
    "email": "usuario@exemplo.com",
    "password": "SenhaSegura123!"
  }'
```

---

## 2. Resposta de Sucesso (`201 Created`)

Define o cookie `HttpOnly` de sessão (`session` / `__Host-session`, `Path=/`, `Max-Age=604800`) para auto-login imediato.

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

- **`400 Bad Request`**: Campos inválidos ou malformados (`{ "success": false, "error": "..." }`).
- **`403 Forbidden`**: Requisição `cross-site` ou `Origin` não permitido (CSRF).
- **`409 Conflict`**: E-mail já cadastrado (`"Este e-mail já está cadastrado"`).
- **`429 Too Many Requests`**: Limite de cadastros por IP excedido.

---

## 4. Fluxograma Conceitual da Rota

<img src="diagrams/register-diagram.svg" height="800">
