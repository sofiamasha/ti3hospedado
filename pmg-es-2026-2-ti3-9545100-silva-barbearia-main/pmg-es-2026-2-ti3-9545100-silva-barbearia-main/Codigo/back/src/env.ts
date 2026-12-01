import 'dotenv/config'

const SEGREDO_DESENVOLVIMENTO = 'dev-super-secret-change-me'
type Variaveis = Record<string, string | undefined>

function segredoJwt(vars: Variaveis, producao: boolean) {
  const segredo = vars.JWT_SECRET
  if (segredo && segredo !== SEGREDO_DESENVOLVIMENTO && segredo.length >= 32) return segredo
  // Em produção a API não sobe com segredo ausente, fraco ou igual ao de exemplo:
  // com um segredo conhecido qualquer pessoa poderia emitir tokens de ADMIN.
  if (producao) {
    throw new Error('JWT_SECRET deve ser definido em produção, com pelo menos 32 caracteres e diferente do valor de exemplo.')
  }
  return segredo || SEGREDO_DESENVOLVIMENTO
}

function origensPermitidas(vars: Variaveis, producao: boolean) {
  const configuradas = (vars.CORS_ORIGIN ?? '').split(',').map(origem => origem.trim()).filter(Boolean)
  if (configuradas.length) return configuradas
  if (producao) throw new Error('CORS_ORIGIN deve listar as origens do front-end em produção (separadas por vírgula).')
  // Em desenvolvimento o front usa o proxy do Vite; estas origens cobrem o acesso direto.
  return ['http://localhost:5173', 'http://127.0.0.1:5173']
}

function intervaloAgenda(vars: Variaveis) {
  const valor = Number(vars.AGENDA_INTERVALO_MINUTOS || 30)
  if (!Number.isInteger(valor) || valor < 5 || valor > 240 || 1440 % valor !== 0) {
    throw new Error('AGENDA_INTERVALO_MINUTOS deve ser um número inteiro entre 5 e 240 que divida o dia (ex.: 10, 15, 20, 30, 60).')
  }
  return valor
}

// Lê e valida a configuração. Exportada separadamente para ser testável.
export function lerEnv(vars: Variaveis = process.env) {
  const producao = vars.NODE_ENV === 'production'
  return {
    producao,
    port: Number(vars.PORT ?? 8080),
    databaseUrl: vars.DATABASE_URL ?? '',
    jwtSecret: segredoJwt(vars, producao),
    jwtExpiresIn: vars.JWT_EXPIRES_IN ?? '7d',
    corsOrigins: origensPermitidas(vars, producao),
    // Espaçamento entre os horários oferecidos na agenda.
    agendaIntervaloMinutos: intervaloAgenda(vars),
    // Sem SMTP_HOST, os e-mails são apenas impressos no console (útil em desenvolvimento).
    smtp: {
      host: vars.SMTP_HOST ?? '',
      port: Number(vars.SMTP_PORT ?? 587),
      user: vars.SMTP_USER ?? '',
      pass: vars.SMTP_PASS ?? '',
      from: vars.SMTP_FROM ?? 'BarberFlow <nao-responda@barberflow.local>',
    },
  }
}

export const env = lerEnv()
