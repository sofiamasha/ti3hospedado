import { Router } from 'express'
import { z } from 'zod'
import type { Prisma, StatusAgendamento } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { requireAuth, requireRole } from '../middleware/auth'
import { AgendamentoError, dataLocal } from '../lib/disponibilidade'
import { notificarCancelamentoPelaBarbearia } from '../lib/notificacoes'

export const minhaAgendaRouter = Router()
minhaAgendaRouter.use(requireAuth, requireRole('BARBEIRO', 'ADMIN'))

const consultaSchema = z.object({ data: z.iso.date(), barbeiroId: z.string().uuid().optional() })
const cancelarSchema = z.object({ motivoCancelamento: z.string().trim().max(1000).optional() })

const selecionar = {
  id: true, dataHora: true, dataFim: true, duracao: true, status: true,
  motivoCancelamento: true,
  cliente: { select: { nome: true, telefone: true } },
  servico: { select: { nome: true } },
  observacoes: true,
} as const satisfies Prisma.AgendamentoSelect

minhaAgendaRouter.get('/', async (req, res) => {
  const { data, barbeiroId } = consultaSchema.parse(req.query)
  const profissionalId = req.usuario!.role === 'BARBEIRO' ? req.usuario!.sub : barbeiroId
  if (!profissionalId) throw new AgendamentoError(400, 'Selecione um barbeiro')
  // A janela inclui o dia inteiro no fuso da barbearia, inclusive reservas canceladas.
  // Filtrar pela data local mantém a mesma interpretação usada na disponibilidade.
  const referencia = new Date(`${data}T12:00:00Z`)
  const inicio = new Date(referencia.getTime() - 24 * 60 * 60 * 1000)
  const fim = new Date(referencia.getTime() + 24 * 60 * 60 * 1000)
  const registros = await prisma.agendamento.findMany({
    where: { barbeiroId: profissionalId, dataHora: { gte: inicio, lt: fim } },
    select: selecionar,
    orderBy: { dataHora: 'asc' },
  })
  res.json(registros.filter(registro => dataLocal(registro.dataHora) === data))
})

type Acao = 'confirmar' | 'concluir' | 'cancelar'

// Transições permitidas a partir de cada ação. O barbeiro só altera os próprios
// atendimentos; o administrador altera os de qualquer profissional.
const regras: Record<Acao, {
  de: StatusAgendamento[]
  para: StatusAgendamento
  tempo: (agora: Date) => Prisma.AgendamentoWhereInput
  erroTempo: string
}> = {
  confirmar: {
    de: ['PENDENTE'],
    para: 'CONFIRMADO',
    tempo: agora => ({ dataFim: { gt: agora } }),
    erroTempo: 'Não é possível confirmar um atendimento que já terminou.',
  },
  concluir: {
    de: ['PENDENTE', 'CONFIRMADO'],
    para: 'CONCLUIDO',
    tempo: agora => ({ dataHora: { lte: agora } }),
    erroTempo: 'Só é possível concluir um atendimento depois do horário de início.',
  },
  cancelar: {
    de: ['PENDENTE', 'CONFIRMADO'],
    para: 'CANCELADO',
    // Atendimentos que já passaram também podem ser cancelados (ex.: cliente faltou),
    // desde que ainda não tenham pagamento registrado.
    tempo: () => ({ pagamento: null }),
    erroTempo: 'Este atendimento já possui pagamento registrado e não pode ser cancelado.',
  },
}

const rotulos: Record<StatusAgendamento, string> = {
  PENDENTE: 'pendente', CONFIRMADO: 'confirmado', CONCLUIDO: 'concluído', CANCELADO: 'cancelado',
}

async function alterarStatus(req: import('express').Request, acao: Acao, extra: Prisma.AgendamentoUpdateManyMutationInput = {}) {
  const id = z.string().uuid().parse(req.params.id)
  const regra = regras[acao]
  const agora = new Date()

  return prisma.$transaction(async tx => {
    const atual = await tx.agendamento.findUnique({ where: { id }, select: { barbeiroId: true, status: true } })
    if (!atual) throw new AgendamentoError(404, 'Agendamento não encontrado')
    if (req.usuario!.role === 'BARBEIRO' && atual.barbeiroId !== req.usuario!.sub) {
      throw new AgendamentoError(403, 'Você só pode alterar os seus próprios atendimentos.')
    }
    if (!regra.de.includes(atual.status)) {
      throw new AgendamentoError(409, `Este atendimento está ${rotulos[atual.status]} e não pode ser alterado por esta ação.`)
    }
    // A condição de status no próprio UPDATE evita que duas alterações simultâneas
    // sobrescrevam uma à outra.
    const { count } = await tx.agendamento.updateMany({
      where: { id, status: { in: regra.de }, ...regra.tempo(agora) },
      data: { status: regra.para, ...extra },
    })
    if (count === 0) {
      const depois = await tx.agendamento.findUnique({ where: { id }, select: { status: true } })
      if (depois && !regra.de.includes(depois.status)) {
        throw new AgendamentoError(409, `Este atendimento está ${rotulos[depois.status]} e não pode ser alterado por esta ação.`)
      }
      throw new AgendamentoError(409, regra.erroTempo)
    }
    return tx.agendamento.findUniqueOrThrow({ where: { id }, select: selecionar })
  })
}

minhaAgendaRouter.put('/:id/confirmar', async (req, res) => {
  res.json(await alterarStatus(req, 'confirmar'))
})

minhaAgendaRouter.put('/:id/concluir', async (req, res) => {
  res.json(await alterarStatus(req, 'concluir'))
})

minhaAgendaRouter.put('/:id/cancelar', async (req, res) => {
  const { motivoCancelamento } = cancelarSchema.parse(req.body ?? {})
  const agendamento = await alterarStatus(req, 'cancelar', { motivoCancelamento: motivoCancelamento || null })
  notificarCancelamentoPelaBarbearia(agendamento.id)
  res.json(agendamento)
})
