import { Router } from 'express'
import { z } from 'zod'
import { Prisma, StatusAgendamento } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { requireAuth, requireRole } from '../middleware/auth'
import { AgendamentoError, consultarDisponibilidade, dataLocal } from '../lib/disponibilidade'
import { notificarAgendamentoCriado } from '../lib/notificacoes'

export const agendamentosRouter = Router()
agendamentosRouter.use(requireAuth)

const camposAgendamento = {
  barbeiroId: z.string().uuid(),
  servicoId: z.string().uuid(),
  dataHora: z.iso.datetime({ offset: true }),
  precoEsperado: z.number().nonnegative().optional(),
  duracaoEsperada: z.number().int().positive().optional(),
}
const criarSchema = z.object(camposAgendamento)
const criarInternoSchema = z.object({
  ...camposAgendamento,
  clienteId: z.string().uuid(),
  observacoes: z.string().trim().max(1000).optional(),
})
const cancelarSchema = z.object({ motivoCancelamento: z.string().trim().max(1000).optional() })
const incluir = {
  servico: { select: { id: true, nome: true } },
  barbeiro: { select: { id: true, nome: true } },
  cliente: { select: { id: true, nome: true, telefone: true } },
} as const
type Registro = Prisma.AgendamentoGetPayload<{ include: typeof incluir }>
const serializar = (agendamento: Registro) => ({ ...agendamento, precoTotal: Number(agendamento.precoTotal) })

const consultaSchema = z.object({
  cliente: z.string().trim().max(100).optional(),
  data: z.iso.date().optional(),
  barbeiroId: z.string().uuid().optional(),
  servicoId: z.string().uuid().optional(),
  status: z.enum(StatusAgendamento).optional(),
})

// RF10: somente leitura, antes da restrição das rotas exclusivas do cliente.
agendamentosRouter.get('/consulta/filtros', requireRole('ADMIN'), async (_req, res) => {
  const servicos = await prisma.servico.findMany({
    // Serviços desativados também podem fazer parte do histórico.
    select: { id: true, nome: true, ativo: true }, orderBy: { nome: 'asc' },
  })
  res.json({ servicos, status: Object.values(StatusAgendamento) })
})

agendamentosRouter.get('/consulta', requireRole('ADMIN'), async (req, res) => {
  const { cliente, data, barbeiroId, servicoId, status } = consultaSchema.parse(req.query)
  const where: Prisma.AgendamentoWhereInput = { barbeiroId, servicoId, status }
  if (cliente) {
    const digitos = cliente.replace(/\D/g, '')
    // O telefone já pode estar salvo com ou sem máscara. A consulta parametrizada
    // normaliza a busca sem mudar os cadastros ou exigir uma nova coluna.
    const telefones = digitos && /^[\d\s()+.\-]+$/.test(cliente)
      ? await prisma.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM "Usuario"
          WHERE strpos(regexp_replace(COALESCE(telefone, ''), '[^0-9]', '', 'g'), ${digitos}) > 0
        `
      : []
    where.OR = [
      { cliente: { nome: { contains: cliente, mode: 'insensitive' } } },
      { cliente: { telefone: { contains: cliente, mode: 'insensitive' } } },
      ...(telefones.length ? [{ clienteId: { in: telefones.map(item => item.id) } }] : []),
    ]
  }
  if (data) {
    // Mesma interpretação de dia usada por Minha Agenda, no fuso da barbearia.
    const referencia = new Date(`${data}T12:00:00Z`)
    where.dataHora = {
      gte: new Date(referencia.getTime() - 86_400_000),
      lt: new Date(referencia.getTime() + 86_400_000),
    }
  }
  const registros = await prisma.agendamento.findMany({
    where, include: incluir, orderBy: [{ dataHora: 'asc' }, { id: 'asc' }],
  })
  res.json(registros.filter(item => !data || dataLocal(item.dataHora) === data).map(serializar))
})

agendamentosRouter.get('/consulta/:id', requireRole('ADMIN'), async (req, res) => {
  const id = z.string().uuid().parse(req.params.id)
  const agendamento = await prisma.agendamento.findUnique({
    where: { id },
    include: {
      cliente: { select: { id: true, nome: true, telefone: true, email: true } },
      barbeiro: { select: { id: true, nome: true, telefone: true, email: true } },
      servico: { select: { id: true, nome: true, descricao: true, ativo: true } },
      pagamento: { select: {
        id: true, valor: true, formaPagamento: true, dataPagamento: true,
        registradoPor: { select: { id: true, nome: true } },
      } },
    },
  })
  if (!agendamento) throw new AgendamentoError(404, 'Agendamento não encontrado')
  res.json({
    ...serializar(agendamento),
    pagamento: agendamento.pagamento
      ? { ...agendamento.pagamento, valor: Number(agendamento.pagamento.valor) }
      : null,
  })
})

interface DadosCriacao {
  barbeiroId: string
  servicoId: string
  dataHora: string
  precoEsperado?: number
  duracaoEsperada?: number
  observacoes?: string
}

async function criarAgendamento(tx: Prisma.TransactionClient, clienteId: string, dados: DadosCriacao) {
  const inicio = new Date(dados.dataHora)
  if (inicio <= new Date()) throw new AgendamentoError(400, 'Escolha uma data e um horário futuros')

  // O lock do barbeiro serializa reservas feitas por clientes, barbeiros ou administradores.
  await tx.$queryRaw`SELECT id FROM "Usuario" WHERE id = ${dados.barbeiroId} FOR UPDATE`
  const cliente = await tx.usuario.findFirst({
    where: { id: clienteId, role: 'CLIENTE' },
    select: { id: true },
  })
  if (!cliente) throw new AgendamentoError(404, 'Cliente não encontrado')

  const { horarios, servico } = await consultarDisponibilidade(tx, {
    barbeiroId: dados.barbeiroId,
    servicoId: dados.servicoId,
    data: dataLocal(inicio),
  })
  if ((dados.precoEsperado !== undefined && !new Prisma.Decimal(dados.precoEsperado).equals(servico.preco))
    || (dados.duracaoEsperada !== undefined && dados.duracaoEsperada !== servico.duracao)) {
    throw new AgendamentoError(409, 'O serviço foi alterado. Confira o novo valor e a duração, selecione um horário e confirme novamente.')
  }
  if (!horarios.some(horario => horario.dataHora === inicio.toISOString())) {
    throw new AgendamentoError(409, 'Horário indisponível. Selecione outro horário.')
  }

  return tx.agendamento.create({
    data: {
      clienteId: cliente.id,
      barbeiroId: dados.barbeiroId,
      servicoId: servico.id,
      dataHora: inicio,
      dataFim: new Date(inicio.getTime() + servico.duracao * 60_000),
      duracao: servico.duracao,
      precoTotal: servico.preco,
      observacoes: dados.observacoes?.trim() || null,
    },
    include: incluir,
  })
}

agendamentosRouter.post('/interno', requireRole('BARBEIRO', 'ADMIN'), async (req, res) => {
  const dados = criarInternoSchema.parse(req.body)
  const agendamento = await prisma.$transaction(
    tx => criarAgendamento(tx, dados.clienteId, dados),
    { isolationLevel: 'ReadCommitted' },
  )
  notificarAgendamentoCriado(agendamento.id)
  res.status(201).json(serializar(agendamento))
})

agendamentosRouter.use(requireRole('CLIENTE'))

agendamentosRouter.post('/', async (req, res) => {
  const dados = criarSchema.parse(req.body)
  const agendamento = await prisma.$transaction(
    tx => criarAgendamento(tx, req.usuario!.sub, dados),
    { isolationLevel: 'ReadCommitted' },
  )
  notificarAgendamentoCriado(agendamento.id)
  res.status(201).json(serializar(agendamento))
})

agendamentosRouter.get('/cliente/:clienteId', async (req, res) => {
  if (req.params.clienteId !== req.usuario!.sub) throw new AgendamentoError(403, 'Acesso negado a agendamentos de outro cliente')
  const agendamentos = await prisma.agendamento.findMany({
    where: { clienteId: req.usuario!.sub }, include: incluir, orderBy: { dataHora: 'desc' },
  })
  res.json(agendamentos.map(serializar))
})

agendamentosRouter.get('/:id', async (req, res) => {
  const id = z.string().uuid().parse(req.params.id)
  const agendamento = await prisma.agendamento.findFirst({ where: { id, clienteId: req.usuario!.sub }, include: incluir })
  if (!agendamento) throw new AgendamentoError(404, 'Agendamento não encontrado')
  res.json(serializar(agendamento))
})

agendamentosRouter.put('/:id/cancelar', async (req, res) => {
  const id = z.string().uuid().parse(req.params.id)
  const dados = cancelarSchema.parse(req.body ?? {})
  const agendamento = await prisma.$transaction(async tx => {
    await tx.agendamento.updateMany({
      where: { id, clienteId: req.usuario!.sub, status: { in: ['PENDENTE', 'CONFIRMADO'] } },
      data: { status: 'CANCELADO', motivoCancelamento: dados.motivoCancelamento || null },
    })
    return tx.agendamento.findFirst({ where: { id, clienteId: req.usuario!.sub }, include: incluir })
  })
  if (!agendamento) throw new AgendamentoError(404, 'Agendamento não encontrado')
  res.json(serializar(agendamento))
})
