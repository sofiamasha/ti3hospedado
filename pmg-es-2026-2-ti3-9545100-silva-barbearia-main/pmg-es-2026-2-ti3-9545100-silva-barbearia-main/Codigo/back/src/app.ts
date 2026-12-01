import cors from 'cors'
import express from 'express'
import { env } from './env'
import { errorHandler, notFound } from './middleware/errorHandler'
import { authRouter } from './routes/auth'
import { healthRouter } from './routes/health'
import { servicosRouter } from './routes/servicos'
import { barbeirosRouter } from './routes/barbeiros'
import { horariosRouter } from './routes/horarios'
import { agendamentosRouter } from './routes/agendamentos'
import { minhaAgendaRouter } from './routes/minhaAgenda'
import { perfilRouter } from './routes/perfil'
import { clientesRouter } from './routes/clientes'
import { pagamentosRouter } from './routes/pagamentos'
import { relatoriosRouter } from './routes/relatorios'

export function createApp() {
  const app = express()

  // Necessário para que req.ip (usado no limite de tentativas de login) seja o IP real
  // do cliente quando a API roda atrás de um proxy reverso.
  if (process.env.TRUST_PROXY) app.set('trust proxy', process.env.TRUST_PROXY)
  app.use(cors({ origin: env.corsOrigins }))
  app.use(express.json({ limit: '100kb' }))

  // Todas as rotas ficam sob um único prefixo: /api.
  const api = express.Router()
  api.use('/health', healthRouter)
  api.use('/auth', authRouter)
  api.use('/servicos', servicosRouter)
  api.use('/barbeiros', barbeirosRouter)
  api.use('/horarios', horariosRouter)
  api.use('/agendamentos', agendamentosRouter)
  api.use('/minha-agenda', minhaAgendaRouter)
  api.use('/perfil', perfilRouter)
  api.use('/clientes', clientesRouter)
  api.use('/pagamentos', pagamentosRouter)
  api.use('/relatorios', relatoriosRouter)
  app.use('/api', api)

  app.use(notFound)
  app.use(errorHandler)

  return app
}
