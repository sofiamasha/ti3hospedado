import { Router } from 'express'
import { z } from 'zod'
import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { hashSenha } from '../lib/auth'
import { requireAuth, requireRole } from '../middleware/auth'
import { consultaDisponibilidadeSchema, consultarDisponibilidade } from '../lib/disponibilidade'

export const barbeirosRouter = Router()

// Todos os endpoints exigem autenticação
barbeirosRouter.use(requireAuth)

barbeirosRouter.get('/agendamento', async (_req, res) => {
  const barbeiros = await prisma.usuario.findMany({
    where: { role: 'BARBEIRO' },
    select: { id: true, nome: true, horarios: { select: { diaSemana: true } } },
    orderBy: { nome: 'asc' },
  })
  res.json(barbeiros.map(({ horarios, ...barbeiro }) => ({ ...barbeiro, diasAtendimento: horarios.map(h => h.diaSemana) })))
})

barbeirosRouter.get('/disponibilidade', async (req, res) => {
  const dados = consultaDisponibilidadeSchema.parse(req.query)
  const { data, horarios } = await consultarDisponibilidade(prisma, dados)
  res.json({ data, horarios })
})

const barbeiroSchema = z.object({
  nome: z.string().min(1, 'Nome é obrigatório'),
  email: z.string().email('E-mail inválido'),
  telefone: z.string().min(1, 'Telefone é obrigatório'),
  senha: z.string().min(6, 'A senha deve ter pelo menos 6 caracteres'),
})

// GET /barbeiros — listar barbeiros
barbeirosRouter.get('/', requireRole('ADMIN'), async (req, res) => {
  const busca = typeof req.query.busca === 'string'
    ? req.query.busca.trim()
    : ''

  const barbeiros = await prisma.usuario.findMany({
    where: {
      role: 'BARBEIRO',
      ...(busca
        ? {
            nome: {
              contains: busca,
              mode: 'insensitive',
            },
          }
        : {}),
    },
    select: {
      id: true,
      nome: true,
      email: true,
      telefone: true,
    },
    orderBy: {
      nome: 'asc',
    },
  })

  res.json(barbeiros)
})

// POST /barbeiros — cadastrar barbeiro
barbeirosRouter.post('/', requireRole('ADMIN'), async (req, res) => {
  const dados = barbeiroSchema.parse(req.body)

  const jaExiste = await prisma.usuario.findUnique({
    where: { email: dados.email },
  })

  if (jaExiste) {
    res.status(409).json({
      message: 'Já existe um usuário com esse e-mail',
    })
    return
  }

  const barbeiro = await prisma.usuario.create({
    data: {
      nome: dados.nome,
      email: dados.email,
      telefone: dados.telefone,
      senhaHash: await hashSenha(dados.senha),
      role: 'BARBEIRO',
    },
    select: {
      id: true,
      nome: true,
      email: true,
      telefone: true,
    },
  })

  res.status(201).json(barbeiro)
})

// PUT /barbeiros/:id — editar barbeiro
barbeirosRouter.put('/:id', requireRole('ADMIN'), async (req, res) => {
  const id = Array.isArray(req.params.id)
    ? req.params.id[0]
    : req.params.id

  const dados = z.object({
    nome: z.string().min(1, 'Nome é obrigatório'),
    email: z.string().email('E-mail inválido'),
    telefone: z.string().min(1, 'Telefone é obrigatório'),
    senha: z.string().min(6, 'A senha deve ter pelo menos 6 caracteres').optional(),
  }).parse(req.body)

  const barbeiro = await prisma.usuario.findFirst({
    where: {
      id,
      role: 'BARBEIRO',
    },
  })

  if (!barbeiro) {
    res.status(404).json({
      message: 'Barbeiro não encontrado',
    })
    return
  }

  const emailExistente = await prisma.usuario.findFirst({
    where: {
      email: dados.email,
      NOT: {
        id,
      },
    },
  })

  if (emailExistente) {
    res.status(409).json({
      message: 'Já existe um usuário com esse e-mail',
    })
    return
  }

  const barbeiroAtualizado = await prisma.usuario.update({
    where: { id },
    data: {
      nome: dados.nome,
      email: dados.email,
      telefone: dados.telefone,
      ...(dados.senha
        ? {
            senhaHash: await hashSenha(dados.senha),
          }
        : {}),
    },
    select: {
      id: true,
      nome: true,
      email: true,
      telefone: true,
    },
  })

  res.json(barbeiroAtualizado)
})

// DELETE /barbeiros/:id — excluir barbeiro
barbeirosRouter.delete('/:id', requireRole('ADMIN'), async (req, res) => {
  const id = Array.isArray(req.params.id)
    ? req.params.id[0]
    : req.params.id

  const barbeiro = await prisma.usuario.findFirst({
    where: {
      id,
      role: 'BARBEIRO',
    },
  })

  if (!barbeiro) {
    res.status(404).json({
      message: 'Barbeiro não encontrado',
    })
    return
  }

  try {
    await prisma.usuario.delete({ where: { id } })
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
      res.status(409).json({ message: 'Este barbeiro possui histórico de agendamentos e não pode ser excluído. Para interromper novas reservas, remova seus horários de atendimento.' })
      return
    }
    throw err
  }

  res.status(204).end()
})
