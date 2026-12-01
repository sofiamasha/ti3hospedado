# Changelog

Todas as mudanças relevantes do BarberFlow são registradas aqui.

O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o projeto adota o
[Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [Não lançado]

## [1.0.0] — 2026-11-28

Primeira baseline de produção.

### Adicionado

- Autenticação com perfis `ADMIN`, `BARBEIRO` e `CLIENTE` (JWT), alteração de senha por código enviado por e-mail e
  limite de tentativas de login.
- Gestão de serviços, barbeiros, clientes e jornadas semanais (com horário de almoço).
- Agendamento pelo cliente e pela barbearia, consulta de horários disponíveis, cancelamento, confirmação e conclusão
  de atendimentos, com notificações por e-mail.
- Registro de pagamentos, faturamento por período e relatório de clientes atendidos.
- Campo `versao` em `GET /api/health`, com a versão do build implantado.
- Manifestos npm com versões fixas e `package-lock.json` no back e no front.
- 21 testes de unidade sem banco (configuração, limite de tentativas, autenticação e disponibilidade), que somam 25
  com os já existentes, e o script `migrar-banco-teste.ts` para o banco isolado `req6_test`.
- Imagens Docker multi-stage da API e do front (nginx), `docker-compose.yml` e Blueprint do Render (`render.yaml`).
- Pipeline de implantação no GitHub Actions com etapas de commit, aceitação e lançamento (GHCR + Render).
- Política de GCS (`CONTRIBUTING.md`), templates de Pull Request e de Solicitação de Mudança e `CODEOWNERS`.

### Alterado

- `node_modules`, `.vite` e resultados de teste deixaram de ser versionados (`.gitignore`).

[Não lançado]: ../../compare/v1.0.0...HEAD
[1.0.0]: ../../releases/tag/v1.0.0
