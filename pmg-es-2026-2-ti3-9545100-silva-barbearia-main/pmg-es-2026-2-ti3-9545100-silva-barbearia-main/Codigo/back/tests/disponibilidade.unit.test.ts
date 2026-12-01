// Testes de unidade da consulta de disponibilidade com um banco falso em memória.
import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import type { Prisma } from '@prisma/client'

process.env.DATABASE_URL ||= 'postgresql://unused:unused@127.0.0.1:1/unused'

type ModDisponibilidade = typeof import('../src/lib/disponibilidade')
let mod: ModDisponibilidade

before(async () => {
  mod = await import('../src/lib/disponibilidade')
})

const BARBEIRO = '11111111-1111-4111-8111-111111111111'
const SERVICO = '22222222-2222-4222-8222-222222222222'
const INEXISTENTE = '99999999-9999-4999-8999-999999999999'
// 2099-01-05 é segunda-feira; "agora" fixo deixa o teste independente do relógio.
const SEGUNDA = '2099-01-05'
const AGORA = new Date('2026-11-28T12:00:00Z')

interface Jornada { horaInicio: string; horaFim: string; almocoInicio?: string | null; almocoFim?: string | null }
interface Ocupado { dataHora: Date; dataFim: Date; status?: string }

// Implementa só as consultas usadas por consultarDisponibilidade.
function bancoFalso({ jornadas = {}, agendamentos = [] }: { jornadas?: Record<string, Jornada>; agendamentos?: Ocupado[] } = {}) {
  const db = {
    usuario: {
      findFirst: async ({ where }: { where: { id: string; role: string } }) =>
        where.id === BARBEIRO && where.role === 'BARBEIRO' ? { id: BARBEIRO } : null,
    },
    servico: {
      findFirst: async ({ where }: { where: { id: string } }) =>
        where.id === SERVICO ? { id: SERVICO, nome: 'Corte', preco: 45, duracao: 30, ativo: true } : null,
    },
    horario: {
      findUnique: async ({ where }: { where: { barbeiroId_diaSemana: { barbeiroId: string; diaSemana: string } } }) => {
        const { barbeiroId, diaSemana } = where.barbeiroId_diaSemana
        const jornada = barbeiroId === BARBEIRO ? jornadas[diaSemana] : undefined
        return jornada ? { barbeiroId, diaSemana, almocoInicio: null, almocoFim: null, ...jornada } : null
      },
    },
    agendamento: {
      findMany: async () => agendamentos
        .filter(a => a.status !== 'CANCELADO')
        .map(({ dataHora, dataFim }) => ({ dataHora, dataFim })),
    },
  }
  return db as unknown as Prisma.TransactionClient
}

function consultar(db: Prisma.TransactionClient, dados: Partial<{ barbeiroId: string; servicoId: string; data: string }> = {}) {
  return mod.consultarDisponibilidade(db, { barbeiroId: BARBEIRO, servicoId: SERVICO, data: SEGUNDA, ...dados }, AGORA, 30)
}

const horas = (resultado: { horarios: Array<{ hora: string }> }) => resultado.horarios.map(h => h.hora)

test('dataLocal converte o instante UTC para a data de São Paulo', () => {
  assert.equal(mod.dataLocal(new Date('2026-01-01T02:59:00Z')), '2025-12-31')
  assert.equal(mod.dataLocal(new Date('2026-01-01T03:00:00Z')), '2026-01-01')
})

test('gera os horários da jornada 09:00–11:00 com intervalo de 30 minutos', async () => {
  const db = bancoFalso({ jornadas: { SEGUNDA: { horaInicio: '09:00', horaFim: '11:00' } } })
  const resultado = await consultar(db)
  assert.deepEqual(horas(resultado), ['09:00', '09:30', '10:00', '10:30'])
  // 09:00 em São Paulo (UTC-3) corresponde a 12:00 UTC.
  assert.equal(resultado.horarios[0].dataHora, '2099-01-05T12:00:00.000Z')
})

test('remove horários que se sobrepõem a agendamentos existentes', async () => {
  const db = bancoFalso({
    jornadas: { SEGUNDA: { horaInicio: '09:00', horaFim: '11:00' } },
    agendamentos: [
      { dataHora: new Date('2099-01-05T12:30:00Z'), dataFim: new Date('2099-01-05T13:00:00Z') },
      // Cancelado não ocupa a agenda.
      { dataHora: new Date('2099-01-05T13:30:00Z'), dataFim: new Date('2099-01-05T14:00:00Z'), status: 'CANCELADO' },
    ],
  })
  assert.deepEqual(horas(await consultar(db)), ['09:00', '10:00', '10:30'])
})

test('não oferece horários dentro do almoço (12:00–13:00)', async () => {
  const db = bancoFalso({
    jornadas: { SEGUNDA: { horaInicio: '11:00', horaFim: '14:00', almocoInicio: '12:00', almocoFim: '13:00' } },
  })
  assert.deepEqual(horas(await consultar(db)), ['11:00', '11:30', '13:00', '13:30'])
})

test('devolve lista vazia para dia sem jornada ou data passada', async () => {
  const db = bancoFalso({ jornadas: { SEGUNDA: { horaInicio: '09:00', horaFim: '11:00' } } })
  // 2099-01-06 é terça-feira, sem jornada cadastrada.
  assert.deepEqual((await consultar(db, { data: '2099-01-06' })).horarios, [])
  // 2020-01-06 é segunda-feira, mas já passou.
  assert.deepEqual((await consultar(db, { data: '2020-01-06' })).horarios, [])
})

test('lança AgendamentoError 404 para barbeiro ou serviço inexistente', async () => {
  const db = bancoFalso({ jornadas: { SEGUNDA: { horaInicio: '09:00', horaFim: '11:00' } } })
  for (const dados of [{ barbeiroId: INEXISTENTE }, { servicoId: INEXISTENTE }]) {
    await assert.rejects(consultar(db, dados), (erro: unknown) => {
      assert.ok(erro instanceof mod.AgendamentoError)
      assert.equal(erro.status, 404)
      return true
    })
  }
})
