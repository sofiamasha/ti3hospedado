-- O preço do serviço passa a usar o mesmo tipo de precoTotal e Pagamento.valor,
-- evitando erros de arredondamento de ponto flutuante.
ALTER TABLE "Servico" ALTER COLUMN "preco" SET DATA TYPE DECIMAL(10,2) USING ROUND("preco"::numeric, 2);
