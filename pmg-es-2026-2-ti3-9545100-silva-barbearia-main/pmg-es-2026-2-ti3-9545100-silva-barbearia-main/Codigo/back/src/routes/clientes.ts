import { Router } from 'express'
import { z } from 'zod'
import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { hashSenha } from '../lib/auth'
import { requireAuth, requireRole } from '../middleware/auth'

export const clientesRouter = Router()

clientesRouter.use(requireAuth)

const consultaSchema = z.object({
  busca: z.string().trim().min(2, 'Informe ao menos 2 caracteres').max(80),
})

const clienteSchema = z.object({
  nome: z.string().min(1, 'Nome é obrigatório'),
  email: z.string().email('E-mail inválido'),
  telefone: z.string().min(1, 'Telefone é obrigatório'),
  senha: z.string().min(6, 'A senha deve ter pelo menos 6 caracteres').optional(),
})

// GET /clientes?busca=... — usado na busca de clientes para agendamento
clientesRouter.get('/', requireRole('BARBEIRO', 'ADMIN'), async (req, res) => {
  const { busca } = consultaSchema.parse(req.query)

  const clientes = await prisma.usuario.findMany({
    where: {
      role: 'CLIENTE',
      OR: [
        { nome: { contains: busca, mode: 'insensitive' } },
        { telefone: { contains: busca, mode: 'insensitive' } },
      ],
    },
    select: {
      id: true,
      nome: true,
      telefone: true,
    },
    orderBy: {
      nome: 'asc',
    },
    take: 8,
  })

  res.json(clientes)
})

// GET /clientes/gerenciar — listar clientes para o administrador
clientesRouter.get('/gerenciar', requireRole('ADMIN'), async (req, res) => {
  const busca =
    typeof req.query.busca === 'string'
      ? req.query.busca.trim()
      : ''

  const clientes = await prisma.usuario.findMany({
    where: {
      role: 'CLIENTE',
      ...(busca
        ? {
            OR: [
              {
                nome: {
                  contains: busca,
                  mode: 'insensitive',
                },
              },
              {
                telefone: {
                  contains: busca,
                  mode: 'insensitive',
                },
              },
            ],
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

  res.json(clientes)
})

// POST /clientes — cadastrar novo cliente
clientesRouter.post('/', requireRole('ADMIN'), async (req, res) => {
  const dados = clienteSchema.parse(req.body)

  const jaExiste = await prisma.usuario.findUnique({
    where: {
      email: dados.email,
    },
  })

  if (jaExiste) {
    res.status(409).json({
      message: 'Já existe um usuário com esse e-mail',
    })
    return
  }

  const cliente = await prisma.usuario.create({
    data: {
      nome: dados.nome,
      email: dados.email,
      telefone: dados.telefone,
      senhaHash: dados.senha
        ? await hashSenha(dados.senha)
        : await hashSenha('123456'),
      role: 'CLIENTE',
    },
    select: {
      id: true,
      nome: true,
      email: true,
      telefone: true,
    },
  })

  res.status(201).json(cliente)
})

// PUT /clientes/:id — editar cliente
clientesRouter.put('/:id', requireRole('ADMIN'), async (req, res) => {
  const id = Array.isArray(req.params.id)
    ? req.params.id[0]
    : req.params.id

  const dados = clienteSchema.parse(req.body)

  const cliente = await prisma.usuario.findFirst({
    where: {
      id,
      role: 'CLIENTE',
    },
  })

  if (!cliente) {
    res.status(404).json({
      message: 'Cliente não encontrado',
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

  const clienteAtualizado = await prisma.usuario.update({
    where: {
      id,
    },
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

  res.json(clienteAtualizado)
})

// DELETE /clientes/:id — excluir cliente
clientesRouter.delete('/:id', requireRole('ADMIN'), async (req, res) => {
  const id = Array.isArray(req.params.id)
    ? req.params.id[0]
    : req.params.id

  const cliente = await prisma.usuario.findFirst({
    where: {
      id,
      role: 'CLIENTE',
    },
  })

  if (!cliente) {
    res.status(404).json({
      message: 'Cliente não encontrado',
    })
    return
  }

  try {
    await prisma.usuario.delete({
      where: {
        id,
      },
    })
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2003'
    ) {
      res.status(409).json({
        message:
          'Este cliente possui histórico de agendamentos e não pode ser excluído.',
      })
      return
    }

    throw err
  }

  res.status(204).end()
})