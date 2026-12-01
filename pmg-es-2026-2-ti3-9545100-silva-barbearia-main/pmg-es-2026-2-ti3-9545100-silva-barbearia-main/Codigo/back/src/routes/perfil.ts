import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import { requireAuth } from '../middleware/auth'

export const perfilRouter = Router()

const perfilSchema = z.object({
  nome: z.string().min(1, 'Nome é obrigatório'),
  email: z.string().email('E-mail inválido'),
  telefone: z.string().optional(),
})

perfilRouter.get('/', requireAuth, async (req, res) => {
  const usuarioId = req.usuario!.sub

  const usuario = await prisma.usuario.findUnique({
    where: { id: usuarioId },
    select: {
      id: true,
      nome: true,
      email: true,
      telefone: true,
      role: true,
    },
  })

  if (!usuario) {
    res.status(404).json({ message: 'Usuário não encontrado' })
    return
  }

  res.json(usuario)
})

perfilRouter.put('/', requireAuth, async (req, res) => {
  const usuarioId = req.usuario!.sub
  const dados = perfilSchema.parse(req.body)

  const emailEmUso = await prisma.usuario.findFirst({
    where: {
      email: dados.email,
      NOT: { id: usuarioId },
    },
  })

  if (emailEmUso) {
    res.status(409).json({ message: 'Este e-mail já está em uso' })
    return
  }

  const usuario = await prisma.usuario.update({
    where: { id: usuarioId },
    data: {
      nome: dados.nome,
      email: dados.email,
      telefone: dados.telefone || null,
    },
    select: {
      id: true,
      nome: true,
      email: true,
      telefone: true,
      role: true,
    },
  })

  res.json(usuario)
})