// Testes de unidade da leitura de configuração (lerEnv), sem banco de dados.
import assert from 'node:assert/strict'
import { test } from 'node:test'

process.env.DATABASE_URL ||= 'postgresql://unused:unused@127.0.0.1:1/unused'

const SEGREDO_FORTE = 'a'.repeat(32)

async function carregar() {
  return (await import('../src/env')).lerEnv
}

test('aplica os padrões de desenvolvimento quando nada é informado', async () => {
  const lerEnv = await carregar()
  const env = lerEnv({})
  assert.equal(env.producao, false)
  assert.equal(env.port, 8080)
  assert.equal(env.jwtSecret, 'dev-super-secret-change-me')
  assert.equal(env.jwtExpiresIn, '7d')
  assert.deepEqual(env.corsOrigins, ['http://localhost:5173', 'http://127.0.0.1:5173'])
  assert.equal(env.agendaIntervaloMinutos, 30)
  assert.equal(env.smtp.host, '')
  assert.equal(env.smtp.port, 587)
})

test('lê PORT, CORS_ORIGIN (lista com trim, ignorando vazios) e SMTP', async () => {
  const lerEnv = await carregar()
  const env = lerEnv({
    PORT: '3000',
    CORS_ORIGIN: ' https://a.exemplo.com , ,https://b.exemplo.com,',
    SMTP_HOST: 'smtp.exemplo.com',
    SMTP_PORT: '2525',
    SMTP_USER: 'usuario',
    SMTP_PASS: 'senha',
    SMTP_FROM: 'Barbearia <contato@exemplo.com>',
  })
  assert.equal(env.port, 3000)
  assert.deepEqual(env.corsOrigins, ['https://a.exemplo.com', 'https://b.exemplo.com'])
  assert.deepEqual(env.smtp, {
    host: 'smtp.exemplo.com', port: 2525, user: 'usuario', pass: 'senha', from: 'Barbearia <contato@exemplo.com>',
  })
})

test('em produção exige JWT_SECRET com 32+ caracteres e diferente do exemplo', async () => {
  const lerEnv = await carregar()
  const base = { NODE_ENV: 'production', CORS_ORIGIN: 'https://app.exemplo.com' }
  for (const JWT_SECRET of [undefined, 'curto', 'dev-super-secret-change-me', 'a'.repeat(31)]) {
    assert.throws(() => lerEnv({ ...base, JWT_SECRET }), /JWT_SECRET/, String(JWT_SECRET))
  }
  const env = lerEnv({ ...base, JWT_SECRET: SEGREDO_FORTE })
  assert.equal(env.producao, true)
  assert.equal(env.jwtSecret, SEGREDO_FORTE)
})

test('em produção exige CORS_ORIGIN', async () => {
  const lerEnv = await carregar()
  for (const CORS_ORIGIN of [undefined, '', ' , ']) {
    assert.throws(() => lerEnv({ NODE_ENV: 'production', JWT_SECRET: SEGREDO_FORTE, CORS_ORIGIN }), /CORS_ORIGIN/)
  }
})

test('valida AGENDA_INTERVALO_MINUTOS', async () => {
  const lerEnv = await carregar()
  for (const valor of ['10', '15', '20', '60', '240']) {
    assert.equal(lerEnv({ AGENDA_INTERVALO_MINUTOS: valor }).agendaIntervaloMinutos, Number(valor))
  }
  for (const valor of ['0', '4', '7', '241', '12.5', 'abc']) {
    assert.throws(() => lerEnv({ AGENDA_INTERVALO_MINUTOS: valor }), /AGENDA_INTERVALO_MINUTOS/, valor)
  }
})
