# 💈 BarberFlow

### Sistema de gerenciamento para barbearia

> O **BarberFlow** é um sistema web desenvolvido para auxiliar no gerenciamento da **Silva Barbearia**, centralizando informações de clientes, barbeiros, serviços e agendamentos.
>
> O sistema tem como objetivo facilitar a organização dos horários, a consulta de serviços e a realização e gerenciamento de agendamentos, proporcionando maior controle para os administradores e praticidade para os clientes.

[![Pipeline de Implantação](../../actions/workflows/pipeline.yml/badge.svg)](../../actions/workflows/pipeline.yml)

---

## 👥 Alunos integrantes da equipe

* **Enzo Casaes Figueiró**
* **Gustavo Nascimento Comam**
* **Gustavo Tadeu Melgaço Valeriano**
* **Sofia de Abreu Botelho**
* **Vinicius Fernandes Soares Cardoso**

---

## 👩‍🏫 Professores responsáveis

* **Juliana**
* **Eveline**

---

## 🧰 Stack

| Camada | Tecnologias |
| ------ | ----------- |
| API (`Codigo/back`) | Node.js 22, TypeScript, Express 5, Prisma 6, PostgreSQL 16, Zod, JWT, bcryptjs, Nodemailer |
| Web (`Codigo/front`) | React 19, TypeScript, Vite 6, React Router 7, Tailwind CSS 4 |
| Testes | `node:test` (unidade e integração), Playwright (aceitação E2E) |
| Infra | Docker (imagens multi-stage), Docker Compose, nginx, GitHub Actions, GHCR, Render |

---

## 📁 Estrutura de pastas

```
.
├── .github/
│   ├── workflows/pipeline.yml        # pipeline de implantação (commit → aceitação → lançamento)
│   ├── ISSUE_TEMPLATE/               # solicitação de mudança (SM)
│   ├── pull_request_template.md
│   └── CODEOWNERS
├── Codigo/
│   ├── back/                         # API REST
│   │   ├── src/                      # rotas, middlewares, regras de negócio
│   │   ├── prisma/                   # schema, migrações versionadas e seed
│   │   ├── scripts/                  # migrar-banco-teste.ts
│   │   ├── tests/                    # *.unit.test.ts (sem banco) e testes de integração
│   │   └── Dockerfile
│   └── front/                        # SPA React
│       ├── src/
│       ├── tests/                    # specs Playwright (aceitação)
│       ├── nginx.conf.template
│       └── Dockerfile
├── Artefatos/                        # documentos do projeto (visão, casos de uso, atas, diagramas)
├── docs/                             # plano de Gerência de Configuração e documentos de apoio
├── docker-compose.yml                # ambiente local (db, mailpit, api, web)
├── render.yaml                       # Blueprint de produção no Render
├── CHANGELOG.md
└── CONTRIBUTING.md                   # política de GCS: branches, commits, versões, PRs
```

---

## 🚀 Como rodar localmente

Pré-requisitos: **Node.js 22+**, **npm** e **Docker** com Docker Compose.

### Opção 1 — desenvolvimento (hot reload)

```bash
# 1. Infraestrutura: PostgreSQL (porta 5433) e Mailpit (SMTP 1025, caixa de entrada em http://localhost:8025)
docker compose up -d

# 2. API (http://localhost:8080/api)
cd Codigo/back
cp .env.example .env
npm ci
npm run db:migrate
npm run db:seed          # usuários de teste (senha 123456)
npm run dev

# 3. Front (http://localhost:5173), em outro terminal
cd Codigo/front
npm ci
npm run dev
```

Contas de teste criadas pelo seed: `admin@silvabarbearia.com`, `vitor@silvabarbearia.com` (barbeiro) e `cliente@exemplo.com`.

### Opção 2 — sistema completo em containers

```bash
docker compose --profile app up -d --build
curl http://localhost:8080/api/health   # {"status":"ok","db":"up","versao":"local"}
```

O front fica em **http://localhost:8081**; o nginx do container repassa `/api/` para a API.

---

## 🧪 Testes

Os testes de integração e de aceitação usam um banco **isolado** chamado `req6_test` e recusam qualquer outro.

```bash
docker compose up -d db
docker compose exec db createdb -U barberflow req6_test
export TEST_DATABASE_URL=postgresql://barberflow:barberflow@localhost:5433/req6_test
```

| Nível | Onde | Comando | Testes |
| ----- | ---- | ------- | ------ |
| Unidade (sem banco) | `Codigo/back` | `npm run test:unit` | 25 |
| Integração (API + PostgreSQL) | `Codigo/back` | `npm run test:integration` | 38 |
| Aceitação E2E (Playwright, desktop + mobile) | `Codigo/front` | `npx playwright install chromium` e depois `npm run test:acceptance` | 18 (9 cenários × 2) |

`npm run test:integration` aplica as migrações no `req6_test` antes de rodar (`scripts/migrar-banco-teste.ts`).
Também há `npm run typecheck` nos dois projetos.

---

## 🔄 Pipeline de implantação

Definido em [`.github/workflows/pipeline.yml`](.github/workflows/pipeline.yml). Roda a cada push na `main`
e em Pull Requests para a `main`. Nos PRs, só as duas primeiras etapas rodam.

| Etapa | O que faz |
| ----- | --------- |
| **1 · Commit** | `npm ci`, build da API (`prisma generate` + `tsc`), typecheck, testes de unidade e de integração (PostgreSQL como service container), build do front e upload dos artefatos `dist/`. |
| **2 · Aceitação** | Sobe a API e o front e executa os testes Playwright em desktop e mobile. O relatório HTML é publicado como artefato. |
| **3 · Lançamento** | Só na `main`. Gera a versão `X.Y.Z+build.N` (a partir do `version` do `Codigo/back/package.json`), publica as imagens `barberflow-api` e `barberflow-web` no GHCR com as tags `<sha>`, `vX.Y.Z-build.N` e `latest`, cria a tag Git `vX.Y.Z-build.N` (baseline de produção), dispara os deploy hooks do Render e faz um smoke test no `/api/health` até a nova `versao` responder. |

### Configuração única do deploy

1. **Blueprint do Render**: no `render.yaml`, troque `OWNER` pelo seu usuário do GitHub em minúsculas. No Render, use
   *New → Blueprint* apontando para este repositório. São criados o banco `barberflow-db` e os serviços
   `barberflow-api` e `barberflow-web`. Ajuste `CORS_ORIGIN` e `API_UPSTREAM` se as URLs geradas forem diferentes.
2. **Pacotes do GHCR públicos**: depois da primeira execução da etapa de lançamento, em *GitHub → Packages*, deixe
   `barberflow-api` e `barberflow-web` com visibilidade **Public** para o Render conseguir baixar as imagens.
3. **Secrets e variables do repositório** (*Settings → Secrets and variables → Actions*):
   - Secrets `RENDER_DEPLOY_HOOK_API` e `RENDER_DEPLOY_HOOK_WEB`: URLs dos deploy hooks de cada serviço no Render.
   - Variables `API_URL` (ex.: `https://barberflow-api.onrender.com`, usada pelo smoke test) e `APP_URL` (URL do front,
     exibida no ambiente `producao`).

   Sem os deploy hooks, o pipeline publica as imagens e só emite um aviso.
4. **Proteção da `main`** (*Settings → Branches*): exigir Pull Request com 1 aprovação (CODEOWNERS) e os checks
   `1 · Commit: build + unidade + integração` e `2 · Aceitação: testes E2E (Playwright)` verdes antes do merge,
   e bloquear force push.

---

## 📐 Gerência de Configuração

As regras de branches, commits, versionamento, migrações e Pull Requests estão em
[CONTRIBUTING.md](CONTRIBUTING.md). O histórico de versões está em [CHANGELOG.md](CHANGELOG.md) e o plano de GCS em
[`docs/`](docs/). Mais detalhes técnicos da API e do front estão em [Codigo/README.md](Codigo/README.md).

---

<div align="center">

### 💈 BarberFlow

**Organizando horários. Simplificando a gestão.**

</div>
