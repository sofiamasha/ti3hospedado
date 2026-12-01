# REQ 6 — agendamentos do cliente

## Executar a aplicação

Com `DATABASE_URL` configurada em `back/.env`, aplique a migração aditiva:

```powershell
cd Codigo/back
npm ci
npx prisma migrate deploy
npm run prisma:generate
npm run dev
```

Em outro terminal:

```powershell
cd Codigo/front
npm ci
npm run dev
```

O banco local continua sendo o PostgreSQL configurado em `back/docker-compose.yml`
(porta 5433). Inicie-o com `npm run db:up` se necessário. Em banco novo, o comando
`npm run db:seed` cria as contas e serviços de exemplo. O administrador precisa
cadastrar a jornada do barbeiro em **Horários**: dias sem jornada não aceitam reservas.
O seed não inventa uma jornada para os profissionais.

Entre como cliente e abra **Agendamento** no painel ou na barra superior.
Dentro do módulo, use **Novo agendamento**, **Meus agendamentos** e **Consultar horários** (REQ 5):

- `/agendamento`: serviço, profissional, data, disponibilidade e resumo.
- `/agendamentos`: histórico com as ações **Visualizar** e **Cancelar** na mesma lista.
  O cancelamento abre um modal com motivo opcional e confirmação; reservas canceladas
  continuam visíveis no histórico e permitem consultar os detalhes.
- `/agendamentos/cancelar`: endereço antigo, redirecionado para `/agendamentos`.
- `/horarios-disponiveis`: consulta de horários do REQ 5, acessível pela navegação interna.

A barra superior tem apenas **Agendamento** como entrada deste módulo. O formulário
organiza data e horários disponíveis juntos e exibe data, horário e duração em linhas
separadas no resumo, seguindo a composição dos wireframes em `Artefatos`.

O valor e a duração são preservados na reserva. Se o catálogo mudar antes da
confirmação, o formulário atualiza o resumo e exige escolher o horário novamente.
Cancelar preserva o histórico e libera imediatamente o intervalo. A opção
**Voltar / Manter Agendamento** fecha o modal sem enviar alteração.

## API

As rotas aceitam `Authorization: Bearer <JWT>` e JSON. As rotas sem `/api` continuam
funcionando para o proxy Vite e consumidores existentes. A identidade do cliente
vem de `sub` no JWT; `clienteId` enviado no corpo não determina o proprietário.

| Método | Endpoint | Contrato |
| --- | --- | --- |
| GET | `/api/servicos` | Serviços ativos para qualquer usuário autenticado |
| GET | `/api/barbeiros/agendamento` | Lista `{ id, nome, diasAtendimento }`, sem contatos ou senha |
| GET | `/api/barbeiros/disponibilidade?barbeiroId=UUID&servicoId=UUID&data=YYYY-MM-DD` | `{ data, horarios: [{ hora: "09:00", dataHora: "...Z" }] }` |
| POST | `/api/agendamentos` | Cria reserva do cliente autenticado; retorna 201 |
| GET | `/api/agendamentos/cliente/{clienteId}` | Histórico do próprio cliente, mais recente primeiro |
| GET | `/api/agendamentos/{id}` | Detalhes da própria reserva |
| PUT | `/api/agendamentos/{id}/cancelar` | Cancela a própria reserva; retorna registro atualizado |

Corpo de criação (envie o `dataHora` retornado pela disponibilidade):

```json
{
  "barbeiroId": "UUID do profissional",
  "servicoId": "UUID do serviço",
  "dataHora": "2099-01-05T12:00:00.000Z",
  "precoEsperado": 45,
  "duracaoEsperada": 30
}
```

`precoEsperado` e `duracaoEsperada` são opcionais para consumidores da API; o
front-end sempre os envia para impedir confirmação de um resumo desatualizado.
O servidor sempre obtém preço e duração do serviço, nunca desses campos.

Corpo de cancelamento:

```json
{ "motivoCancelamento": "Imprevisto pessoal" }
```

O motivo é opcional, limitado a 1.000 caracteres, com espaços externos removidos.
`{}` cancela sem motivo. Repetir o cancelamento mantém o primeiro motivo.

O retorno de uma reserva inclui `id`, `clienteId`, `barbeiroId`, `servicoId`,
`servico: { id, nome }`, `barbeiro: { id, nome }`, `dataHora`, `dataFim`, `duracao`,
`precoTotal` numérico, `status`, `motivoCancelamento`, `createdAt` e `updatedAt`.
O banco mapeia os vínculos para `cliente_id`, `barbeiro_id`, `servico_id`, e datas
para `data_hora`/`data_fim`. O status inicial é `PENDENTE`.

- Datas são interpretadas em `America/Sao_Paulo`, independentemente do fuso do servidor.
- Candidatos são gerados a cada 15 minutos a partir do início da jornada.
- A duração inteira deve caber na jornada e não interceptar `PENDENTE` ou `CONFIRMADO`.
- Horários passados e dias sem jornada não ficam disponíveis.
- Criações usam transação READ COMMITTED com lock da linha do barbeiro, seguido
  de nova consulta de disponibilidade. Processos concorrentes compartilham o mesmo lock no PostgreSQL.
- 400: entrada inválida/data passada; 401: ausência de autenticação; 403: perfil
  indevido ou consulta da lista de outro cliente; 404: registro inexistente ou
  detalhe/cancelamento de outro cliente; 409: horário ocupado ou resumo desatualizado.
- As relações preservam o histórico. A exclusão de barbeiro com reservas retorna
  409 explicativo; remover suas jornadas impede novas reservas e mantém as existentes.

## Testes reproduzíveis (PostgreSQL isolado)

Os testes exigem `TEST_DATABASE_URL` apontando para um banco chamado `req6_test`.
Eles criam e removem apenas seus próprios registros. Não usam mocks de banco.

Crie o container de testes uma vez (se já existir, use `docker start barberflow-req6-test`):

```powershell
docker run -d --name barberflow-req6-test -e POSTGRES_USER=barberflow -e POSTGRES_PASSWORD=barberflow -e POSTGRES_DB=req6_test -p 127.0.0.1:55436:5432 postgres:16-alpine
```

Prepare e execute a API, a partir de `Codigo/back`:

```powershell
$env:TEST_DATABASE_URL='postgresql://barberflow:barberflow@127.0.0.1:55436/req6_test'
$env:DATABASE_URL=$env:TEST_DATABASE_URL
npx prisma migrate deploy
npm run build
npm test
```

No mesmo terminal, execute o navegador:

```powershell
cd ../front
npm ci
npx playwright install chromium
npm run build
npm run test:e2e
```

Playwright inicia a API na porta 8086 e o front-end na 5176, encerrando ambos
ao concluir. `VITE_API_TARGET` permite direcionar o proxy de desenvolvimento;
o padrão permanece `http://localhost:8080`. Os testes cobrem Chromium desktop
e emulação móvel; não representam execução em Safari/iPhone físico.

A suíte verifica criação/persistência, modais, foco, manter/cancelar com motivo,
liberação do horário, status, JWT/propriedade, conflito concorrente, datas,
jornada, duração, serviço inativo, preservação do histórico, confirmação de
preço alterado e larguras de 375, 414, 768, 1024 e 1440 px sem rolagem horizontal.
Capturas e traces ficam em `front/test-results` (ignorados pelo Git).

Após os testes, o container pode ser parado com `docker stop barberflow-req6-test`.
Para voltar ao banco de desenvolvimento no mesmo terminal, remova as variáveis
temporárias com `Remove-Item Env:DATABASE_URL, Env:TEST_DATABASE_URL`.
