import { Router } from 'express'
import { z } from 'zod'
import type { Servico } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { requireAuth } from '../middleware/auth'
import { requireRole } from '../middleware/auth'

export const servicosRouter = Router()

// Todos os endpoints exigem autenticação
servicosRouter.use(requireAuth)

const servicoSchema = z.object({
  nome: z.string().min(1, 'Nome é obrigatório'),
  preco: z.number()
    .positive('Preço deve ser maior que zero')
    .max(99_999_999.99, 'Preço acima do limite permitido')
    // O banco guarda o preço como Decimal(10, 2): no máximo duas casas decimais.
    .refine(valor => Math.abs(valor * 100 - Math.round(valor * 100)) < 1e-6, 'Use no máximo duas casas decimais'),
  duracao: z.number().int().positive('Duração deve ser maior que zero'),
  descricao: z.string().optional().default(''),
})

const idSchema = z.string().uuid('Identificador de serviço inválido')

// O Prisma devolve Decimal; a API continua expondo o preço como número.
const serializar = (servico: Servico) => ({ ...servico, preco: Number(servico.preco) })

// GET /servicos — lista serviços ativos (qualquer autenticado)
servicosRouter.get('/', async (_req, res) => {
  const servicos = await prisma.servico.findMany({
    where: { ativo: true },
    orderBy: { nome: 'asc' },
  })
  res.json(servicos.map(serializar))
})

// POST /servicos — cadastrar novo serviço (apenas ADMIN)
servicosRouter.post('/', requireRole('ADMIN'), async (req, res) => {
  const dados = servicoSchema.parse(req.body)

  const servico = await prisma.servico.create({ data: dados })
  res.status(201).json(serializar(servico))
})

// PUT /servicos/:id — editar serviço existente (apenas ADMIN)
servicosRouter.put('/:id', requireRole('ADMIN'), async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const dados = servicoSchema.parse(req.body)

  const servico = await prisma.servico.update({
    where: { id },
    data: dados,
  })
  res.json(serializar(servico))
})

// DELETE /servicos/:id — soft delete (apenas ADMIN)
servicosRouter.delete('/:id', requireRole('ADMIN'), async (req, res) => {
  const id = idSchema.parse(req.params.id)

  await prisma.servico.update({
    where: { id },
    data: { ativo: false },
  })
  res.status(204).end()
})

