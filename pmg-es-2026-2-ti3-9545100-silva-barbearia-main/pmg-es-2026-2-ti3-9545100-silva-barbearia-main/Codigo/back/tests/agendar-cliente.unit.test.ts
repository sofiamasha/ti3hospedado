import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { randomUUID } from 'node:crypto'
import type { Server } from 'node:http'

process.env.DATABASE_URL ||= 'postgresql://unused:unused@127.0.0.1:1/unused'

let server: Server
let base: string
let token: (role: 'CLIENTE' | 'ADMIN' | 'BARBEIRO') => string

async function request(path: string, jwt?: string, method = 'GET', body?: unknown) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  // O fetch do Node tipa json() como unknown; o corpo é inspecionado livremente nas asserções.
  const corpo: any = await response.json()
  return { status: response.status, body: corpo }
}

before(async () => {
  const { gerarToken } = await import('../src/lib/auth')
  token = role => gerarToken({ sub: randomUUID(), role, nome: 'Teste' })
  const { createApp } = await import('../src/app')
  server = createApp().listen(0, '127.0.0.1')
  await new Promise<void>(resolve => server.once('listening', resolve))
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`
})

after(async () => {
  if (server) await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
})

test('protege a busca de clientes e valida o termo antes de consultar o banco', async () => {
  assert.equal((await request('/api/clientes?busca=Lu')).status, 401)
  assert.equal((await request('/api/clientes?busca=Lu', token('CLIENTE'))).status, 403)
  assert.equal((await request('/api/clientes?busca=L', token('BARBEIRO'))).status, 400)
})

test('protege o agendamento interno e valida os campos antes de abrir a transacao', async () => {
  const body = { clienteId: 'invalido', barbeiroId: 'invalido', servicoId: 'invalido', dataHora: 'invalida' }
  assert.equal((await request('/api/agendamentos/interno', token('CLIENTE'), 'POST', body)).status, 403)
  assert.equal((await request('/api/agendamentos/interno', token('ADMIN'), 'POST', body)).status, 400)
})

test('RF10 exige administrador em todos os endpoints de consulta', async () => {
  for (const path of ['/consulta', '/consulta/filtros', `/consulta/${randomUUID()}`]) {
    const url = `/api/agendamentos${path}`
    assert.equal((await request(url)).status, 401)
    assert.equal((await request(url, 'token-invalido')).status, 401)
    for (const role of ['CLIENTE', 'BARBEIRO'] as const) {
      assert.equal((await request(url, token(role))).status, 403)
    }
    // A API responde apenas sob o prefixo /api.
    assert.equal((await request(`/agendamentos${path}`, token('ADMIN'))).status, 404)
  }
})

test('RF10 valida filtros e identificador antes de acessar o banco', async () => {
  const jwt = token('ADMIN')
  for (const query of [
    'data=2026-02-30', 'data=27%2F10%2F2026', 'barbeiroId=invalido', 'servicoId=invalido',
    'status=FINALIZADO', 'status=PENDENTE&status=CANCELADO', `cliente=${'a'.repeat(101)}`,
  ]) {
    const result = await request(`/api/agendamentos/consulta?${query}`, jwt)
    assert.equal(result.status, 400, query)
    assert.equal(result.body.message, 'Dados inválidos')
  }
  assert.equal((await request('/api/agendamentos/consulta/invalido', jwt)).status, 400)
})
