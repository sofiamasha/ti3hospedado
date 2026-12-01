-- Separada da migração anterior: o PostgreSQL só permite usar um novo valor de enum
-- depois que a transação que o criou foi confirmada.
-- Atendimentos que já tiveram o pagamento registrado passam a constar como concluídos.
UPDATE "Agendamento"
SET "status" = 'CONCLUIDO'
WHERE "status" IN ('PENDENTE', 'CONFIRMADO')
  AND "id" IN (SELECT "agendamentoId" FROM "Pagamento");
