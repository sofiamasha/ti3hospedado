
import { Router } from 'express'
import { z } from 'zod'
import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { AgendamentoError } from '../lib/disponibilidade'
import { requireAuth, requireRole } from '../middleware/auth'

export const pagamentosRouter = Router()

pagamentosRouter.use(requireAuth, requireRole('ADMIN', 'BARBEIRO'))

const registrarSchema = z.object({
  agendamentoId: z.string().uuid(),
  formaPagamento: z.enum([
    'PIX',
    'DINHEIRO',
    'CARTAO_CREDITO',
    'CARTAO_DEBITO',
  ]),
})

// Lista somente atendimentos encerrados, não cancelados e ainda não pagos.
pagamentosRouter.get('/disponiveis', async (req, res) => {
  const agora = new Date()

  const agendamentos = await prisma.agendamento.findMany({
    where: {
        dataFim: { lte: agora },
        status: { not: 'CANCELADO' },
        pagamento: null,
        ...(req.usuario!.role === 'BARBEIRO'
        ? { barbeiroId: req.usuario!.sub }
        : {}),
    },
    include: {
        cliente: { select: { id: true, nome: true } },
        barbeiro: { select: { id: true, nome: true } },
        servico: { select: { id: true, nome: true } },
    },
    orderBy: { dataHora: 'desc' },
    })

  res.json(
    agendamentos.map((a) => ({
      id: a.id,
      cliente: a.cliente,
      barbeiro: a.barbeiro,
      servico: a.servico,
      dataHora: a.dataHora,
      dataFim: a.dataFim,
      valor: Number(a.precoTotal),
    })),
  )
})

pagamentosRouter.get('/historico', async (req, res) => {
  const pagamentos = await prisma.pagamento.findMany({
    where: req.usuario!.role === 'BARBEIRO'
        ? {
            agendamento: {
            barbeiroId: req.usuario!.sub,
            },
        }
        : {},
    include: {
        agendamento: {
        include: {
            cliente: { select: { nome: true } },
            barbeiro: { select: { nome: true } },
            servico: { select: { nome: true } },
        },
        },
    },
    orderBy: { dataPagamento: 'desc' },
    })

  res.json(
    pagamentos.map((p) => ({
      id: p.id,
      cliente: p.agendamento.cliente.nome,
      barbeiro: p.agendamento.barbeiro.nome,
      servico: p.agendamento.servico.nome,
      valor: Number(p.valor),
      formaPagamento: p.formaPagamento,
      dataPagamento: p.dataPagamento,
    })),
  )
})

// Registra o pagamento de um atendimento que já terminou.
pagamentosRouter.post('/', async (req, res) => {
  const dados = registrarSchema.parse(req.body)
  const agora = new Date()

  const agendamento = await prisma.agendamento.findUnique({
    where: { id: dados.agendamentoId },
    include: { pagamento: true },
  })

  if (!agendamento) {
    res.status(404).json({ message: 'Agendamento não encontrado.' })
    return
  }

  if (
    req.usuario!.role === 'BARBEIRO' &&
    agendamento.barbeiroId !== req.usuario!.sub
    ) {
    res.status(403).json({
        message: 'Você só pode registrar pagamentos dos seus próprios atendimentos.',
    })
    return
    }

  if (agendamento.status === 'CANCELADO') {
    res.status(400).json({
      message: 'Não é possível pagar um agendamento cancelado.',
    })
    return
  }

  if (agendamento.dataFim > agora) {
    res.status(400).json({
      message: 'Só é possível registrar o pagamento após o término do atendimento.',
    })
    return
  }

  if (agendamento.pagamento) {
    res.status(409).json({
      message: 'Este agendamento já possui um pagamento registrado.',
    })
    return
  }

  try {
    const pagamento = await prisma.$transaction(async tx => {
      // Registrar o pagamento encerra o atendimento. A condição de status impede
      // pagar um agendamento que foi cancelado entre a validação e a gravação.
      const { count } = await tx.agendamento.updateMany({
        where: { id: agendamento.id, status: { not: 'CANCELADO' } },
        data: { status: 'CONCLUIDO' },
      })
      if (count === 0) throw new AgendamentoError(400, 'Não é possível pagar um agendamento cancelado.')
      return tx.pagamento.create({
      data: {
        agendamentoId: agendamento.id,
        registradoPorId: req.usuario!.sub,
        valor: agendamento.precoTotal,
        formaPagamento: dados.formaPagamento,
      },
      include: {
        agendamento: {
          include: {
            cliente: { select: { nome: true } },
            servico: { select: { nome: true } },
          },
        },
      },
      })
    })

    res.status(201).json({
      id: pagamento.id,
      agendamentoId: pagamento.agendamentoId,
      cliente: pagamento.agendamento.cliente.nome,
      servico: pagamento.agendamento.servico.nome,
      valor: Number(pagamento.valor),
      formaPagamento: pagamento.formaPagamento,
      dataPagamento: pagamento.dataPagamento,
    })
  } catch (erro) {
    // A restrição única do banco também impede pagamentos duplicados
    // quando duas requisições tentam registrar o mesmo atendimento.
    if (
      erro instanceof Prisma.PrismaClientKnownRequestError &&
      erro.code === 'P2002'
    ) {
      res.status(409).json({
        message: 'Este agendamento já possui um pagamento registrado.',
      })
      return
    }

    throw erro
  }
})
