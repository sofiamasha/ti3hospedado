-- O pagamento pode ser registrado por ADMIN ou BARBEIRO, então o nome "administradorId" era enganoso.
ALTER TABLE "Pagamento" RENAME COLUMN "administradorId" TO "registradoPorId";

ALTER TABLE "Pagamento" RENAME CONSTRAINT "Pagamento_administradorId_fkey" TO "Pagamento_registradoPorId_fkey";
