import type { DiaSemana, Prisma } from '@prisma/client'
import { z } from 'zod'
import { env } from '../env'

export class AgendamentoError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

export const consultaDisponibilidadeSchema = z.object({
  barbeiroId: z.string().uuid(),
  servicoId: z.string().uuid(),
  data: z.iso.date(),
})

export const FUSO = 'America/Sao_Paulo'
const dias: DiaSemana[] = ['DOMINGO', 'SEGUNDA', 'TERCA', 'QUARTA', 'QUINTA', 'SEXTA', 'SABADO']
const formatador = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})

function partes(date: Date) {
  return Object.fromEntries(formatador.formatToParts(date).map(p => [p.type, p.value]))
}

export function dataLocal(date: Date) {
  const p = partes(date)
  return `${p.year}-${p.month}-${p.day}`
}

// Converte o horário da barbearia usando as regras IANA, sem depender do fuso do servidor.
function instante(data: string, hora: string) {
  const utc = new Date(`${data}T${hora}:00Z`)
  const p = partes(utc)
  const representado = Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`)
  return new Date(utc.getTime() * 2 - representado)
}

function minutos(hora: string) {
  const [h, m] = hora.split(':').map(Number)
  return h * 60 + m
}

export async function consultarDisponibilidade(
  db: Prisma.TransactionClient,
  dados: z.infer<typeof consultaDisponibilidadeSchema>,
  agora = new Date(),
  intervalo = env.agendaIntervaloMinutos,
) {
  const { barbeiroId, servicoId, data } = dados
  const barbeiro = await db.usuario.findFirst({ where: { id: barbeiroId, role: 'BARBEIRO' }, select: { id: true } })
  if (!barbeiro) throw new AgendamentoError(404, 'Barbeiro não encontrado')
  const servico = await db.servico.findFirst({ where: { id: servicoId, ativo: true } })
  if (!servico) throw new AgendamentoError(404, 'Serviço ativo não encontrado')
  const diaSemana = dias[new Date(`${data}T12:00:00Z`).getUTCDay()]
  const jornada = await db.horario.findUnique({ where: { barbeiroId_diaSemana: { barbeiroId, diaSemana } } })
  const horarios: Array<{ hora: string; dataHora: string }> = []
  if (!jornada || data < dataLocal(agora)) return { data, horarios, servico }
  const inicio = instante(data, jornada.horaInicio)
  const fim = instante(data, jornada.horaFim)
  const ocupados = await db.agendamento.findMany({
    where: { barbeiroId, status: { not: 'CANCELADO' }, dataHora: { lt: fim }, dataFim: { gt: inicio } },
    select: { dataHora: true, dataFim: true },
  })
  const almoco = jornada.almocoInicio && jornada.almocoFim
    ? { inicio: minutos(jornada.almocoInicio), fim: minutos(jornada.almocoFim) }
    : null
  for (let m = minutos(jornada.horaInicio); m + servico.duracao <= minutos(jornada.horaFim); m += intervalo) {
    const hora = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
    const candidato = instante(data, hora)
    const termino = new Date(candidato.getTime() + servico.duracao * 60_000)
    if (candidato <= agora || ocupados.some(o => candidato < o.dataFim && termino > o.dataHora)) continue
    // O serviço não pode invadir o horário de almoço do barbeiro.
    if (almoco && m < almoco.fim && m + servico.duracao > almoco.inicio) continue
    horarios.push({ hora, dataHora: candidato.toISOString() })
  }
  return { data, horarios, servico }
}
