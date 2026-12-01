# REQ 15 - Agendar Horario para Cliente Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Permitir que barbeiros e administradores pesquisem um cliente e salvem um atendimento na agenda.

**Architecture:** A API ganha consulta protegida de clientes e criacao interna transacional. O React ganha uma pagina responsiva integrada ao `Layout`, e a agenda passa a aceitar o barbeiro selecionado.

**Tech Stack:** React, TypeScript, Tailwind, Express, Prisma/PostgreSQL, Zod e Playwright.

**Spec:** `Artefatos/documentos_interface/Interface_Usuario_Agendar_Horários_Cliente_REQ15_BarberFlow.pdf` e requisitos fornecidos no chat.

## Global Constraints

- Manter o tema claro existente.
- Autorizar apenas `BARBEIRO` e `ADMIN` no fluxo interno.
- Preservar o fluxo do cliente e alteracoes nao relacionadas.

### Task 1: API e persistencia

**Files:** `Codigo/back/tests/agendamentos.test.ts`, `Codigo/back/src/routes/clientes.ts`, `Codigo/back/src/routes/agendamentos.ts`, `Codigo/back/src/routes/minhaAgenda.ts`, `Codigo/back/src/app.ts`, `Codigo/back/prisma/schema.prisma`, nova migracao Prisma.

- [x] Escrever testes de busca, autorizacao, criacao interna, observacoes e reflexo na agenda.
- [x] Executar os testes e confirmar falha por funcionalidade ausente.
- [x] Implementar schema, migracao e rotas com Zod/Prisma.
- [x] Gerar o Prisma Client e executar testes/typecheck.

### Task 2: Tela e navegacao

**Files:** `Codigo/front/tests/agendar-cliente.spec.ts`, `Codigo/front/src/pages/AgendarCliente.tsx`, `Codigo/front/src/App.tsx`, `Codigo/front/src/components/Layout.tsx`, `Codigo/front/src/pages/MinhaAgenda.tsx`, `Codigo/front/src/lib/types.ts`.

- [x] Escrever E2E do fluxo do barbeiro e confirmar falha porque a rota nao existe.
- [x] Implementar autocomplete, seletores, disponibilidade, resumo, validacao e comandos.
- [x] Integrar menu, guardas e retorno para a agenda selecionada.
- [x] Executar E2E, build e typecheck.

### Task 3: Verificacao final

- [x] Executar suites completas de API e front-end.
- [x] Verificar larguras 375, 414, 768, 1024 e 1440 sem overflow.
- [x] Inspecionar a tela preenchida e revisar o diff, preservando `Catalogo.tsx`.
