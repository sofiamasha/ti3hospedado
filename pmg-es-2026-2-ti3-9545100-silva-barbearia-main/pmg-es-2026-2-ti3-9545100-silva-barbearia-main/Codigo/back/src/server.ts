import { createApp } from './app'
import { env } from './env'
import { prisma } from './lib/prisma'
import { aguardarNotificacoes } from './lib/notificacoes'

const app = createApp()

const server = app.listen(env.port, () => {
  console.log(`API BarberFlow rodando em http://localhost:${env.port}/api`)
})

async function shutdown(signal: string) {
  console.log(`\n${signal} recebido, encerrando...`)
  server.close()
  await aguardarNotificacoes()
  await prisma.$disconnect()
  process.exit(0)
}

process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))
