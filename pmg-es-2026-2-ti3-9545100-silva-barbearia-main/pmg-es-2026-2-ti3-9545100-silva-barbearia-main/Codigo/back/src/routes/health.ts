import { Router } from 'express'
import { prisma } from '../lib/prisma'

export const healthRouter = Router()

healthRouter.get('/', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`
    // versao vem do build da imagem (APP_VERSION); o pipeline a usa para confirmar a implantação.
    res.json({ status: 'ok', db: 'up', versao: process.env.APP_VERSION ?? 'dev' })
  } catch {
    res.status(503).json({ status: 'degraded', db: 'down' })
  }
})
