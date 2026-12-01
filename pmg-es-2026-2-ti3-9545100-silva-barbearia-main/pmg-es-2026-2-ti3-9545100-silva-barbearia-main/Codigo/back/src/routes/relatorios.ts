import { Router } from 'express'
import { Prisma, type FormaPagamento } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import { requireAuth, requireRole } from '../middleware/auth'

export const relatoriosRouter = Router()

relatoriosRouter.use(requireAuth, requireRole('ADMIN'))

const periodoSchema = z.object({
  dataInicial: z.string().min(1, 'Data inicial é obrigatória'),
  dataFinal: z.string().min(1, 'Data final é obrigatória'),
})

// GET /relatorios/clientes-atendidos
relatoriosRouter.get('/clientes-atendidos', async (req, res) => {
  const { dataInicial, dataFinal } = periodoSchema.parse(req.query)

  const inicio = new Date(`${dataInicial}T00:00:00-03:00`)
  const fim = new Date(`${dataFinal}T00:00:00-03:00`)
  fim.setDate(fim.getDate() + 1)

  if (inicio >= fim) {
    res.status(400).json({
      message: 'A data inicial deve ser anterior ou igual à data final.',
    })
    return
  }

  const pagamentos = await prisma.pagamento.findMany({
    where: {
      agendamento: {
        dataHora: {
          gte: inicio,
          lt: fim,
        },
        status: {
          not: 'CANCELADO',
        },
      },
    },
    include: {
      agendamento: {
        include: {
          cliente: {
            select: {
              nome: true,
            },
          },
          barbeiro: {
            select: {
              nome: true,
            },
          },
          servico: {
            select: {
              nome: true,
            },
          },
        },
      },
    },
    orderBy: {
      agendamento: {
        dataHora: 'asc',
      },
    },
  })

  const itens = pagamentos.map((pagamento) => ({
    id: pagamento.id,
    cliente: pagamento.agendamento.cliente.nome,
    servico: pagamento.agendamento.servico.nome,
    barbeiro: pagamento.agendamento.barbeiro.nome,
    dataAtendimento: pagamento.agendamento.dataHora,
    valorPago: Number(pagamento.valor),
  }))

  const valorTotal = itens.reduce(
    (total, item) => total + item.valorPago,
    0,
  )

  res.json({
    itens,
    totalAtendimentos: itens.length,
    valorTotal,
  })
})

const dataFaturamentoSchema = z.iso.date().refine(data => !data.startsWith('0000-'), {
  message: 'Informe uma data válida no formato YYYY-MM-DD.',
})

const periodoFaturamentoSchema = z.object({
  dataInicial: dataFaturamentoSchema,
  dataFinal: dataFaturamentoSchema,
}).refine(periodo => periodo.dataInicial <= periodo.dataFinal, {
  message: 'A data inicial deve ser anterior ou igual à data final.',
})

const diaEmSaoPaulo = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric', month: '2-digit', day: '2-digit', era: 'short',
})

function inicioDoDiaEmSaoPaulo(data: Date) {
  const dia = data.getUTCFullYear() * 10_000 + (data.getUTCMonth() + 1) * 100 + data.getUTCDate()
  let inicio = data.getTime() - 86_400_000
  let fim = data.getTime() + 86_400_000

  // Encontra o primeiro instante do dia nas regras IANA, inclusive quando o
  // horário de verão histórico fez o dia começar à 01h em vez de meia-noite.
  while (inicio < fim) {
    const meio = Math.floor((inicio + fim) / 2)
    const partes = Object.fromEntries(
      diaEmSaoPaulo.formatToParts(meio).map(parte => [parte.type, parte.value]),
    )
    const anoLocal = partes.era === 'BC' ? 1 - Number(partes.year) : Number(partes.year)
    const diaLocal = anoLocal * 10_000 + Number(partes.month) * 100 + Number(partes.day)
    if (diaLocal < dia) inicio = meio + 1
    else fim = meio
  }

  return new Date(inicio)
}

// GET /relatorios/faturamento
relatoriosRouter.get('/faturamento', async (req, res) => {
  const periodo = periodoFaturamentoSchema.safeParse(req.query)
  if (!periodo.success) {
    res.status(400).json({ message: periodo.error.issues[0].message })
    return
  }

  const { dataInicial, dataFinal } = periodo.data
  const diaInicial = new Date(`${dataInicial}T00:00:00Z`)
  const diaSeguinte = new Date(`${dataFinal}T00:00:00Z`)
  diaSeguinte.setUTCDate(diaSeguinte.getUTCDate() + 1)

  const pagamentos = await prisma.pagamento.findMany({
    where: {
      dataPagamento: {
        gte: inicioDoDiaEmSaoPaulo(diaInicial),
        lt: inicioDoDiaEmSaoPaulo(diaSeguinte),
      },
    },
    select: {
      valor: true,
      formaPagamento: true,
      agendamento: { select: { servico: { select: { id: true, nome: true } } } },
    },
  })

  let faturamentoTotal = new Prisma.Decimal(0)
  const porServico = new Map<string, {
    servicoId: string
    servico: string
    quantidade: number
    faturamento: Prisma.Decimal
    formasPagamento: Set<FormaPagamento>
  }>()

  for (const pagamento of pagamentos) {
    const servico = pagamento.agendamento.servico
    const item = porServico.get(servico.id) ?? {
      servicoId: servico.id,
      servico: servico.nome,
      quantidade: 0,
      faturamento: new Prisma.Decimal(0),
      formasPagamento: new Set<FormaPagamento>(),
    }
    item.quantidade += 1
    item.faturamento = item.faturamento.plus(pagamento.valor)
    item.formasPagamento.add(pagamento.formaPagamento)
    porServico.set(servico.id, item)
    faturamentoTotal = faturamentoTotal.plus(pagamento.valor)
  }

  const quantidadeServicosPagos = pagamentos.length
  const ticketMedio = quantidadeServicosPagos
    ? faturamentoTotal.div(quantidadeServicosPagos)
    : new Prisma.Decimal(0)

  res.json({
    dataInicial,
    dataFinal,
    faturamentoTotal: faturamentoTotal.toFixed(2),
    quantidadeServicosPagos,
    ticketMedio: ticketMedio.toFixed(2),
    servicos: [...porServico.values()]
      .sort((a, b) => a.servico.localeCompare(b.servico, 'pt-BR') || a.servicoId.localeCompare(b.servicoId))
      .map(item => ({
        ...item,
        faturamento: item.faturamento.toFixed(2),
        formasPagamento: [...item.formasPagamento].sort(),
      })),
  })
})
