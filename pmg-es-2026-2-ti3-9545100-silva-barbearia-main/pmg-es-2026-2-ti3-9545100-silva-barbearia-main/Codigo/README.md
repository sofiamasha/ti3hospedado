# Código do Projeto — BarberFlow

Sistema de gerenciamento da **Silva Barbearia** (Ouro Preto/MG).
O projeto é dividido em dois aplicativos independentes: uma **API REST** (`back/`)
e uma **interface web** (`front/`).

> ### Estado atual
> Implementados: autenticação com perfis, serviços, barbeiros, jornadas semanais
> e fluxo de agendamento, consulta e cancelamento do cliente.
> Veja [REQ 6: configuração, API e testes](REQ6.md).

---

## Sumário

- [Stack](#stack)
- [Estrutura de diretórios](#estrutura-de-diretórios)
- [Pré-requisitos](#pré-requisitos)
- [Como rodar](#como-rodar)
- [Contas de teste](#contas-de-teste)
- [Scripts disponíveis](#scripts-disponíveis)
- [API](#api)
- [Variáveis de ambiente](#variáveis-de-ambiente)
- [Como funciona a autenticação](#como-funciona-a-autenticação)
- [Solução de problemas](#solução-de-problemas)
- [Próximos passos](#próximos-passos)

---

## Stack

| Camada     | Tecnologias                                                                 |
| ---------- | -------------------------------------------------------------------------- |
| Back-end   | Node.js 22+, Express 5, TypeScript, Prisma ORM, PostgreSQL 16, Zod, JWT, bcryptjs |
| Front-end  | React 19, TypeScript, Vite 6, React Router 7, Tailwind CSS 4               |
| Infra      | Docker Compose (PostgreSQL + Mailpit), Dockerfiles multi-stage, GitHub Actions |

---

## Estrutura de diretórios

```
Codigo/
├── README.md            # este arquivo
│
├── back/                # API REST
│   ├── src/
│   │   ├── routes/
│   │   │   ├── auth.ts        # POST /api/auth/register, POST /api/auth/login, POST /api/auth/alterar-senha[/codigo], GET /api/auth/me
│   │   │   └── health.ts      # GET /api/health (status da API + banco)
│   │   ├── middleware/
│   │   │   ├── auth.ts        # requireAuth (valida JWT) e requireRole (autorização por perfil)
│   │   │   └── errorHandler.ts# tradução de erros Zod/Prisma + rota 404
│   │   ├── lib/
│   │   │   ├── auth.ts        # hash de senha (bcrypt) e geração/verificação de JWT
│   │   │   └── prisma.ts      # instância compartilhada do PrismaClient
│   │   ├── app.ts            # cria o app Express e registra as rotas
│   │   ├── env.ts            # leitura tipada das variáveis de ambiente
│   │   └── server.ts         # sobe o servidor HTTP e trata shutdown
│   ├── prisma/
│   │   ├── schema.prisma     # modelo de dados (hoje: apenas Usuario + enum Role)
│   │   ├── migrations/       # migrações versionadas (geradas por prisma migrate)
│   │   └── seed.ts           # cria usuários de teste
│   ├── Dockerfile            # imagem de produção (multi-stage)
│   ├── .env.example          # modelo de configuração
│   └── package.json
│
└── front/               # Interface web (SPA)
    ├── src/
    │   ├── auth/
    │   │   ├── AuthContext.tsx  # estado de sessão: login, registrar, logout, /me
    │   │   └── RequireAuth.tsx  # guarda de rota (redireciona para /login)
    │   ├── components/
    │   │   ├── Layout.tsx       # cabeçalho com usuário logado + botão sair
    │   │   └── ui.tsx           # Button, Input, Field, Card, Alert
    │   ├── lib/
    │   │   ├── api.ts           # cliente HTTP (fetch + token no header)
    │   │   └── types.ts         # tipos compartilhados (Usuario, Role)
    │   ├── pages/
    │   │   ├── Login.tsx        # tela de login
    │   │   ├── Register.tsx     # cadastro de novo usuário
    │   │   └── Painel.tsx       # tela pós-login (placeholder)
    │   ├── App.tsx             # definição das rotas
    │   ├── main.tsx            # bootstrap (Router + AuthProvider)
    │   └── index.css           # Tailwind + estilos base
    ├── vite.config.ts          # plugins + proxy /api -> localhost:8080
    ├── .env.example
    └── package.json
```

Testes, Docker, pipeline e implantação estão descritos no [README da raiz](../README.md).

---

## Pré-requisitos

- **Node.js 22 ou superior** e **npm**
- **Docker** + **Docker Compose** (para o banco PostgreSQL local)

Verifique com:

```bash
node -v   # >= 22
docker -v
```

---

## Como rodar

O back-end e o front-end rodam em terminais separados. Rode o back-end primeiro.

### 1. Back-end (`Codigo/back/`)

```bash
docker compose up -d        # na raiz do repositório: PostgreSQL (porta 5433) + Mailpit

cd Codigo/back
npm ci                      # instala as dependências fixadas no package-lock.json
cp .env.example .env        # cria a configuração local

npm run db:migrate          # aplica as migrações no banco
npm run db:seed             # popula usuários de teste

npm run dev                 # inicia a API em http://localhost:8080/api
```

Para confirmar que subiu: `curl http://localhost:8080/api/health` deve responder
`{"status":"ok","db":"up","versao":"dev"}`.

### 2. Front-end (`Codigo/front/`)

Em outro terminal:

```bash
cd Codigo/front

npm ci

npm run dev                 # inicia a interface em http://localhost:5173
```

Abra **http://localhost:5173** no navegador. O Vite repassa `/api/*` para a
API em `http://localhost:8080/api`, então não é necessário configurar CORS em desenvolvimento.

### Parando tudo

- `Ctrl+C` em cada terminal encerra a API e o front-end.
- `docker compose down` (na raiz) derruba os containers (os dados ficam
  guardados em um volume Docker e voltam no próximo `docker compose up -d`).

---

## Contas de teste

Criadas pelo `npm run db:seed`. A senha é a mesma para todas: **`123456`**.

| Perfil       | E-mail                     |
| ------------ | -------------------------- |
| Administrador| `admin@silvabarbearia.com` |
| Barbeiro     | `vitor@silvabarbearia.com` |
| Cliente      | `cliente@exemplo.com`      |

Também é possível criar uma conta nova pela tela **"Registrar novo usuário"**
(sempre criada com perfil `CLIENTE`).

---

## Scripts disponíveis

### Back-end

| Comando                  | Descrição                                        |
| ------------------------ | ----------------------------------------------- |
| `npm run dev`            | API com recarga automática (tsx watch)          |
| `npm run build`          | `prisma generate` + compila TypeScript p/ `dist/` |
| `npm start`              | Executa o build de `dist/`                       |
| `npm run typecheck`      | Checagem de tipos sem gerar arquivos             |
| `npm run db:migrate`     | Aplica as migrações pendentes (`prisma migrate deploy`) |
| `npm run db:seed`        | Popula o banco com os usuários de teste          |
| `npm run test:unit`      | Testes de unidade (sem banco)                    |
| `npm run test:integration` | Migra o banco `req6_test` e roda os testes de integração |
| `npm test`               | Unidade + integração                             |

Para criar uma migração nova em desenvolvimento: `npx prisma migrate dev --name descricao`.

### Front-end

| Comando             | Descrição                                     |
| ------------------- | -------------------------------------------- |
| `npm run dev`       | Dev server com hot reload                     |
| `npm run build`     | Checagem de tipos + build de produção (`dist/`) |
| `npm run preview`   | Serve localmente o build de produção          |
| `npm run typecheck` | Checagem de tipos                             |
| `npm run test:acceptance` | Testes de aceitação E2E (Playwright)    |

---

## API

Base URL: `http://localhost:8080/api` (todas as rotas ficam sob o prefixo `/api`)

| Método | Rota             | Autenticação | Descrição                                   |
| ------ | ---------------- | ------------ | ------------------------------------------- |
| GET    | `/health`        | —            | Status da API e conexão com o banco         |
| POST   | `/auth/register` | —            | Cria usuário (perfil `CLIENTE`) e retorna token |
| POST   | `/auth/login`    | —            | Autentica e retorna `{ token, usuario }`. Após 5 senhas erradas para o mesmo e-mail (ou 20 do mesmo IP) responde `429` por 15 min |
| POST   | `/auth/alterar-senha/codigo` | — | Envia código de 6 dígitos para o e-mail (`email`) |
| POST   | `/auth/alterar-senha` | —       | Troca a senha com o código (`email`, `codigo`, `novaSenha`) |
| GET    | `/auth/me`       | Bearer token | Dados do usuário do token                   |

**Exemplo de login:**

```bash
curl -X POST http://localhost:8080/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@silvabarbearia.com","senha":"123456"}'
```

Resposta:

```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "usuario": { "sub": "<uuid>", "role": "ADMIN", "nome": "Administrador Silva" }
}
```

Nas rotas protegidas, envie o token no header `Authorization: Bearer <token>`.

---

## Variáveis de ambiente

### Back-end (`back/.env`)

| Variável         | Descrição                        | Padrão                                                                       |
| ---------------- | -------------------------------- | -------------------------------------------------------------------------- |
| `PORT`           | Porta HTTP da API               | `8080`                                                                     |
| `DATABASE_URL`   | String de conexão do PostgreSQL | `postgresql://barberflow:barberflow@localhost:5433/barberflow?schema=public` |
| `JWT_SECRET`     | Segredo de assinatura dos tokens| `dev-super-secret-change-me` *(obrigatório em produção: ≥ 32 caracteres e diferente do exemplo)* |
| `JWT_EXPIRES_IN` | Validade do token               | `7d`                                                                      |
| `CORS_ORIGIN`    | Origens do front liberadas no CORS (separadas por vírgula) | `http://localhost:5173` em dev *(obrigatório em produção)* |
| `TRUST_PROXY`    | Valor de `trust proxy` do Express quando atrás de proxy reverso | vazio |
| `AGENDA_INTERVALO_MINUTOS` | Espaçamento entre os horários oferecidos na agenda | `30` |
| `SMTP_*`         | Servidor de e-mail (código de senha, confirmação e cancelamento de agendamento). Sem `SMTP_HOST`, o e-mail só é impresso no console | Mailpit local |

### Front-end (`front/.env`)

| Variável       | Descrição                                             | Padrão |
| -------------- | ---------------------------------------------------- | ------ |
| `VITE_API_URL` | Caminho base da API (em dev, `/api` é redirecionado pelo Vite) | `/api` |

---

## Como funciona a autenticação

1. O usuário faz **login** ou **cadastro** → a API valida os dados, confere a
   senha com `bcrypt` e devolve um **JWT** assinado (`JWT_SECRET`).
2. O front guarda o token no `localStorage` (`barberflow.token`) e o envia em
   toda requisição no header `Authorization: Bearer <token>`.
3. Ao recarregar a página, o front chama `GET /api/auth/me` para restaurar a sessão.
4. O payload do token carrega `sub` (id), `role` e `nome`. O middleware
   `requireRole(...)` já existe no back para restringir rotas futuras por perfil.

---

## Solução de problemas

| Sintoma | Causa / Solução |
| ------- | --------------- |
| `Bind for 0.0.0.0:5432 failed: port is already allocated` | Já existe outro PostgreSQL na 5432. Este projeto usa a **porta 5433** no host de propósito — confira se o `.env` aponta para `localhost:5433`. |
| `Can't reach database server` no back | O container não subiu. Rode `docker compose up -d` na raiz e aguarde alguns segundos. |
| Front carrega mas login dá erro de rede | A API não está rodando em `http://localhost:8080/api`, ou o `.env` do front foi alterado. |
| `prisma migrate` pede para resetar o banco | O histórico de migrações divergiu do banco. Em ambiente de desenvolvimento, `npx prisma migrate reset` recria tudo (apaga os dados). |
| Porta 5173 ou 8080 ocupada | Feche o processo que está usando, ou ajuste `PORT` (back) / `server.port` no `vite.config.ts` (front). |

---

## Próximos passos

Possíveis evoluções fora do REQ 6: agenda operacional do barbeiro, confirmação
administrativa dos atendimentos e inativação de profissionais preservando histórico.
