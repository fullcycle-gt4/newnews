# Rota de Sessão do Usuário: `GET /api/auth/me`

Retorna os dados públicos do usuário autenticado a partir do cookie `HttpOnly` stateful (`session` ou `__Host-session`), validando a sessão no PostgreSQL (com renovação sliding de 7 dias).

> **Nota sobre `/api/user/profile`:** O endpoint `GET /api/user/profile` permanece reservado para expansão futura da camada de perfil completo, preferências e edição de conta sob `/api/user/*`.

- **Método:** `GET`
- **Rota:** `/api/auth/me`
- **Autenticação:** Requerida (Cookie `HttpOnly`)

---

## 1. Cookies da Requisição

| Cookie | Descrição | Obrigatório |
| :--- | :--- | :--- |
| `session` / `__Host-session` | Token opaco de sessão emitido por `/login` ou `/register`. | Sim |

### Exemplo com cURL
```bash
curl -b cookies.txt http://localhost:8080/api/auth/me \
  -H "Accept: application/json"
```

---

## 2. Resposta de Sucesso (`200 OK`)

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

- **`401 Unauthorized`**: Cookie ausente ou sessão inválida/expirada.

---

## 4. Fluxograma Conceitual da Rota

<img src="diagrams/profile-diagram.svg" height="800">
