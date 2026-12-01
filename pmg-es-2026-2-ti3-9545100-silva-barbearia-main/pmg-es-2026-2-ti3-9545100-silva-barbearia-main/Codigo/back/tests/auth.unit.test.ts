// Testes de unidade de senha, JWT e dos middlewares de autenticação/autorização, sem banco.
import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import type { NextFunction, Request, Response } from 'express'

process.env.DATABASE_URL ||= 'postgresql://unused:unused@127.0.0.1:1/unused'

type ModAuth = typeof import('../src/lib/auth')
type ModMiddleware = typeof import('../src/middleware/auth')
let auth: ModAuth
let middleware: ModMiddleware

before(async () => {
  auth = await import('../src/lib/auth')
  middleware = await import('../src/middleware/auth')
})

// Resposta falsa do Express: registra o status e o corpo enviados.
function respostaFalsa() {
  const res = {
    statusCode: 200,
    corpo: undefined as unknown,
    status(codigo: number) { res.statusCode = codigo; return res },
    json(corpo: unknown) { res.corpo = corpo; return res },
  }
  return res
}

function executar(handler: (req: Request, res: Response, next: NextFunction) => void, req: Partial<Request>) {
  const res = respostaFalsa()
  let chamouNext = false
  handler(req as Request, res as unknown as Response, () => { chamouNext = true })
  return { res, chamouNext }
}

const payload = { sub: '11111111-1111-4111-8111-111111111111', role: 'CLIENTE' as const, nome: 'Cliente Teste' }

test('hashSenha gera hash bcrypt e conferirSenha só aceita a senha correta', async () => {
  const hash = await auth.hashSenha('segredo123')
  assert.match(hash, /^\$2[aby]\$10\$/)
  assert.notEqual(hash, 'segredo123')
  assert.equal(await auth.conferirSenha('segredo123', hash), true)
  assert.equal(await auth.conferirSenha('errada', hash), false)
})

test('gerarToken e verificarToken fazem ida e volta do payload', () => {
  const token = auth.gerarToken(payload)
  const lido = auth.verificarToken(token)
  assert.equal(lido.sub, payload.sub)
  assert.equal(lido.role, payload.role)
  assert.equal(lido.nome, payload.nome)
})

test('verificarToken rejeita token adulterado', () => {
  const [cabecalho, , assinatura] = auth.gerarToken(payload).split('.')
  const corpoAdulterado = Buffer.from(JSON.stringify({ ...payload, role: 'ADMIN' })).toString('base64url')
  assert.throws(() => auth.verificarToken(`${cabecalho}.${corpoAdulterado}.${assinatura}`))
})

test('requireAuth: 401 sem header, 401 com token inválido e next() com token válido', () => {
  const semHeader = executar(middleware.requireAuth, { headers: {} })
  assert.equal(semHeader.res.statusCode, 401)
  assert.equal(semHeader.chamouNext, false)

  const invalido = executar(middleware.requireAuth, { headers: { authorization: 'Bearer token-invalido' } })
  assert.equal(invalido.res.statusCode, 401)
  assert.equal(invalido.chamouNext, false)

  const req: Partial<Request> = { headers: { authorization: `Bearer ${auth.gerarToken(payload)}` } }
  const valido = executar(middleware.requireAuth, req)
  assert.equal(valido.chamouNext, true)
  assert.equal(valido.res.corpo, undefined)
  assert.equal(req.usuario?.sub, payload.sub)
  assert.equal(req.usuario?.role, 'CLIENTE')
})

test("requireRole('ADMIN'): 401 sem usuário, 403 para CLIENTE e next() para ADMIN", () => {
  const somenteAdmin = middleware.requireRole('ADMIN')

  const anonimo = executar(somenteAdmin, {})
  assert.equal(anonimo.res.statusCode, 401)
  assert.equal(anonimo.chamouNext, false)

  const cliente = executar(somenteAdmin, { usuario: payload })
  assert.equal(cliente.res.statusCode, 403)
  assert.equal(cliente.chamouNext, false)

  const admin = executar(somenteAdmin, { usuario: { ...payload, role: 'ADMIN' } })
  assert.equal(admin.chamouNext, true)
})
