import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import { requireAuth, requireRole } from '../middleware/auth'

export const horariosRouter = Router()

// Todos os endpoints exigem autenticação
horariosRouter.use(requireAuth)

const DIAS_SEMANA = [
  'SEGUNDA',
  'TERCA',
  'QUARTA',
  'QUINTA',
  'SEXTA',
  'SABADO',
  'DOMINGO',
] as const

const horaRegex = /^([01]\d|2[0-3]):([0-5]\d)$/

const horarioSchema = z
  .object({
    barbeiroId: z.string().min(1, 'Barbeiro é obrigatório'),
    diaSemana: z.enum(DIAS_SEMANA, {
      message: 'Dia da semana inválido',
    }),
    horaInicio: z
      .string()
      .regex(horaRegex, 'Horário de início inválido (use HH:mm)'),
    horaFim: z
      .string()
      .regex(horaRegex, 'Horário de término inválido (use HH:mm)'),
    // Intervalo de almoço é opcional; string vazia significa "sem almoço".
    almocoInicio: z
      .string()
      .regex(horaRegex, 'Início do almoço inválido (use HH:mm)')
      .nullish()
      .or(z.literal('').transform(() => null)),
    almocoFim: z
      .string()
      .regex(horaRegex, 'Fim do almoço inválido (use HH:mm)')
      .nullish()
      .or(z.literal('').transform(() => null)),
  })
  .refine((dados) => dados.horaInicio < dados.horaFim, {
    message: 'O horário de início deve ser anterior ao horário de término',
    path: ['horaInicio'],
  })
  .refine((dados) => !dados.almocoInicio === !dados.almocoFim, {
    message: 'Informe o início e o fim do horário de almoço',
    path: ['almocoInicio'],
  })
  .refine(
    (dados) =>
      !dados.almocoInicio ||
      !dados.almocoFim ||
      (dados.horaInicio < dados.almocoInicio &&
        dados.almocoInicio < dados.almocoFim &&
        dados.almocoFim < dados.horaFim),
    {
      message:
        'O horário de almoço deve estar dentro do expediente e o início deve ser anterior ao fim',
      path: ['almocoInicio'],
    }
  )
  .transform((dados) => ({
    ...dados,
    almocoInicio: dados.almocoInicio ?? null,
    almocoFim: dados.almocoFim ?? null,
  }))

const selectHorario = {
  id: true,
  barbeiroId: true,
  diaSemana: true,
  horaInicio: true,
  horaFim: true,
  almocoInicio: true,
  almocoFim: true,
  barbeiro: {
    select: {
      id: true,
      nome: true,
    },
  },
} as const

async function buscarBarbeiro(barbeiroId: string) {
  return prisma.usuario.findFirst({
    where: { id: barbeiroId, role: 'BARBEIRO' },
  })
}

// GET /horarios — lista horários (todos autenticados), com filtro opcional por barbeiro
horariosRouter.get('/', async (req, res) => {
  const barbeiroId =
    typeof req.query.barbeiroId === 'string' ? req.query.barbeiroId : undefined

  const horarios = await prisma.horario.findMany({
    where: barbeiroId ? { barbeiroId } : {},
    select: selectHorario,
    orderBy: [{ barbeiro: { nome: 'asc' } }, { diaSemana: 'asc' }],
  })

  res.json(horarios)
})

// POST /horarios — cadastrar horário (apenas ADMIN)
horariosRouter.post('/', requireRole('ADMIN'), async (req, res) => {
  const dados = horarioSchema.parse(req.body)

  const barbeiro = await buscarBarbeiro(dados.barbeiroId)
  if (!barbeiro) {
    res.status(404).json({ message: 'Barbeiro não encontrado' })
    return
  }

  const jaExiste = await prisma.horario.findFirst({
    where: { barbeiroId: dados.barbeiroId, diaSemana: dados.diaSemana },
  })
  if (jaExiste) {
    res.status(409).json({
      message: 'Já existe um horário cadastrado para esse barbeiro nesse dia',
    })
    return
  }

  const horario = await prisma.horario.create({
    data: dados,
    select: selectHorario,
  })

  res.status(201).json(horario)
})

// PUT /horarios/:id — editar horário (apenas ADMIN)
horariosRouter.put('/:id', requireRole('ADMIN'), async (req, res) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id
  const dados = horarioSchema.parse(req.body)

  const horarioExistente = await prisma.horario.findUnique({ where: { id } })
  if (!horarioExistente) {
    res.status(404).json({ message: 'Horário não encontrado' })
    return
  }

  const barbeiro = await buscarBarbeiro(dados.barbeiroId)
  if (!barbeiro) {
    res.status(404).json({ message: 'Barbeiro não encontrado' })
    return
  }

  const conflito = await prisma.horario.findFirst({
    where: {
      barbeiroId: dados.barbeiroId,
      diaSemana: dados.diaSemana,
      NOT: { id },
    },
  })
  if (conflito) {
    res.status(409).json({
      message: 'Já existe um horário cadastrado para esse barbeiro nesse dia',
    })
    return
  }

  const horario = await prisma.horario.update({
    where: { id },
    data: dados,
    select: selectHorario,
  })

  res.json(horario)
})

// DELETE /horarios/:id — excluir horário (apenas ADMIN)
horariosRouter.delete('/:id', requireRole('ADMIN'), async (req, res) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id

  const horarioExistente = await prisma.horario.findUnique({ where: { id } })
  if (!horarioExistente) {
    res.status(404).json({ message: 'Horário não encontrado' })
    return
  }

  await prisma.horario.delete({ where: { id } })

  res.status(204).end()
})
