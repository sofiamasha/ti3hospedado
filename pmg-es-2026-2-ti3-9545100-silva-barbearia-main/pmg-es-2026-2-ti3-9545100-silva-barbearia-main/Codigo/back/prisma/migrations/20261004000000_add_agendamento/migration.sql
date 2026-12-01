CREATE TYPE "StatusAgendamento" AS ENUM ('PENDENTE', 'CONFIRMADO', 'CANCELADO');

CREATE TABLE "Agendamento" (
  "id" TEXT NOT NULL,
  "cliente_id" TEXT NOT NULL,
  "barbeiro_id" TEXT NOT NULL,
  "servico_id" TEXT NOT NULL,
  "data_hora" TIMESTAMPTZ(3) NOT NULL,
  "data_fim" TIMESTAMPTZ(3) NOT NULL,
  "duracao" INTEGER NOT NULL,
  "preco_total" DECIMAL(10,2) NOT NULL,
  "status" "StatusAgendamento" NOT NULL DEFAULT 'PENDENTE',
  "motivo_cancelamento" VARCHAR(1000),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Agendamento_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Agendamento_intervalo_check" CHECK ("data_fim" > "data_hora" AND "duracao" > 0 AND "preco_total" >= 0),
  CONSTRAINT "Agendamento_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Agendamento_barbeiro_id_fkey" FOREIGN KEY ("barbeiro_id") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Agendamento_servico_id_fkey" FOREIGN KEY ("servico_id") REFERENCES "Servico"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "Agendamento_cliente_id_data_hora_idx" ON "Agendamento"("cliente_id", "data_hora");
CREATE INDEX "Agendamento_barbeiro_id_data_hora_data_fim_idx" ON "Agendamento"("barbeiro_id", "data_hora", "data_fim");
