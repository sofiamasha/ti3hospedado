# Como contribuir com o BarberFlow

Este documento é a política de Gerência de Configuração de Software (GCS) do repositório. O plano completo está em
[`docs/`](docs/).

## 1. Fluxo de trabalho: GitHub Flow

A `main` é a única branch de longa duração. Ela é protegida e está sempre pronta para produção: todo merge nela
dispara o pipeline, que implanta a nova versão.

1. Crie uma branch a partir da `main` atualizada.
2. Faça commits pequenos, seguindo o padrão da seção 2.
3. Abra um Pull Request para a `main` usando o template.
4. O pipeline roda as etapas de commit e de aceitação. Com tudo verde e a aprovação do CODEOWNER, faça o merge.
5. Apague a branch depois do merge.

### Nomes de branch

| Prefixo | Uso | Exemplo |
| ------- | --- | ------- |
| `feature/<id>-descricao` | Nova funcionalidade, ligada à issue/requisito `<id>` | `feature/42-relatorio-faturamento` |
| `fix/descricao` | Correção de defeito | `fix/horario-almoco-sobreposto` |
| `hotfix/descricao` | Correção urgente de produção | `hotfix/login-bloqueado` |
| `docs/descricao` | Só documentação | `docs/plano-gcs` |
| `ci/descricao` | Pipeline e infraestrutura | `ci/cache-playwright` |
| `test/descricao` | Só testes | `test/unidade-disponibilidade` |

Use letras minúsculas e hífens, sem acentos.

## 2. Mensagens de commit: Conventional Commits

Formato: `tipo(escopo opcional): descrição no imperativo, em português`

| Tipo | Quando usar |
| ---- | ----------- |
| `feat` | Nova funcionalidade |
| `fix` | Correção de defeito |
| `docs` | Documentação |
| `test` | Criação ou ajuste de testes |
| `build` | Dependências, manifestos, Docker |
| `ci` | Pipeline |
| `refactor` | Mudança de código sem alterar comportamento |
| `chore` | Tarefas de manutenção |

Escopos comuns: `api`, `web`, `docker`, `pipeline`. Uma mudança incompatível leva `!` após o tipo
(`feat(api)!: ...`) e um rodapé `BREAKING CHANGE:`.

Exemplos:

```
feat(api): versão do build no health check
fix(web): corrige filtro de status na consulta de agendamentos
test(api): testes de unidade sem banco e migração do banco de testes isolado
```

## 3. Versionamento: SemVer

A versão do sistema é o campo `version` de `Codigo/back/package.json` e `Codigo/front/package.json`, que ficam
sempre iguais, no formato `MAJOR.MINOR.PATCH`:

- **MAJOR**: mudança incompatível (API, banco sem migração retrocompatível).
- **MINOR**: nova funcionalidade compatível.
- **PATCH**: correção compatível.

A versão é atualizada no PR que fecha o release, junto com o `CHANGELOG.md`. A cada lançamento, o pipeline gera:

- a versão de build `X.Y.Z+build.N`, onde `N` é o número da execução do pipeline (aparece em `GET /api/health`, campo `versao`);
- a tag Git `vX.Y.Z-build.N`, que marca a baseline de produção;
- as imagens `ghcr.io/<owner>/barberflow-api` e `barberflow-web` com as tags `<sha>`, `vX.Y.Z-build.N` e `latest`.

Releases fechados recebem também uma tag anotada `vX.Y.Z` (ex.: `v1.0.0`).

## 4. Banco de dados e migrações

- Toda mudança no `schema.prisma` vem acompanhada de uma migração nova em `Codigo/back/prisma/migrations`, gerada com
  `npx prisma migrate dev --name descricao`.
- **Uma migração já aplicada (que está na `main`) nunca é editada nem apagada.** Para corrigir, crie outra migração.
- Em produção, as migrações são aplicadas automaticamente com `prisma migrate deploy` quando o container da API sobe.
- Os testes usam apenas o banco isolado `req6_test`.

## 5. Configuração e segredos

- Nunca versione `.env` nem segredos. Use `.env.example` como modelo e atualize-o sempre que criar uma variável.
- Segredos de produção ficam no Render e nos *Secrets* do GitHub Actions.

## 6. Checklist de Pull Request

- [ ] A branch segue o padrão de nomes e os commits seguem Conventional Commits.
- [ ] Testes novos ou atualizados cobrem a mudança; `npm run test:unit`, `npm run test:integration` e
      `npm run test:acceptance` passam localmente.
- [ ] `npm run typecheck` e `npm run build` passam no back e no front.
- [ ] Mudança de banco tem migração nova; nenhuma migração existente foi alterada.
- [ ] Variáveis de ambiente novas foram documentadas no `.env.example`.
- [ ] `CHANGELOG.md` atualizado na seção `[Não lançado]`.
- [ ] Pipeline verde (etapas 1 · Commit e 2 · Aceitação).
- [ ] Se for mudança relevante, existe uma Solicitação de Mudança (issue `[SM]`) aprovada e vinculada.
