import { Prisma } from '@prisma/client'
import type { ErrorRequestHandler, RequestHandler } from 'express'
import { ZodError } from 'zod'
import { AgendamentoError } from '../lib/disponibilidade'

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ message: 'Rota não encontrada' })
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AgendamentoError) {
    res.status(err.status).json({ message: err.message })
    return
  }
  if (err instanceof ZodError) {
    res.status(400).json({ message: 'Dados inválidos', issues: err.issues })
    return
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2025') {
      res.status(404).json({ message: 'Registro não encontrado' })
      return
    }
    if (err.code === 'P2002') {
      res.status(409).json({ message: 'Registro já existe' })
      return
    }
    if (err.code === 'P2003') {
      res.status(400).json({ message: 'Referência inválida (registro relacionado inexistente)' })
      return
    }
  }

  console.error(err)
  res.status(500).json({ message: 'Erro interno do servidor' })
}
