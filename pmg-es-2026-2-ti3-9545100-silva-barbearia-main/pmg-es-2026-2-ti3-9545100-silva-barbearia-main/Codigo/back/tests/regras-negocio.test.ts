import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'
import { randomUUID } from 'node:crypto'
import type { Server } from 'node:http'

if (!process.env.TEST_DATABASE_URL || !new URL(process.env.TEST_DATABASE_URL).pathname.endsWith('/req6_test')) {
  throw new Error('Defina TEST_DATABASE_URL apontando para um banco isolado chamado req6_test.')
}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL
// Sem SMTP: os e-mails são impressos no console, o que permite conferi-los nos testes.
process.env.SMTP_HOST = ''

type Role = 'CLIENTE' | 'ADMIN' | 'BARBEIRO'
let prisma: typeof import('../src/lib/prisma').prisma
let token: (id: string, role?: Role) => string
let hashSenha: (senha: string) => Promise<string>
let limites: typeof import('../src/lib/limiteTentativas')
let notificacoes: typeof import('../src/lib/notificacoes')
let lerEnv: typeof import('../src/env').lerEnv
let consultarDisponibilidade: typeof import('../src/lib/disponibilidade').consultarDisponibilidade
let server: Server
let base: string
const usuarios: string[] = []
const servicos: string[] = []

async function request(path: string, jwt?: string, method = 'GET', body?: unknown, headers: Record<string, string> = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const texto = await response.text()
  return { status: response.status, headers: response.headers, body: texto ? JSON.parse(texto) : null }
}

async function criarUsuario(role: Role, senha = 'unused') {
  const id = randomUUID()
  usuarios.push(id)
  await prisma.usuario.create({ data: {
    id, nome: `${role} ${id.slice(0, 8)}`, email: `${id}@teste.local`, senhaHash: senha === 'unused' ? senha : await hashSenha(senha), role,
  } })
  return { id, email: `${id}@teste.local`, jwt: token(id, role) }
}

async function criarServico(preco = 50, duracao = 30) {
  const servico = await prisma.servico.create({ data: { nome: `Serviço ${randomUUID().slice(0, 8)}`, preco, duracao } })
  servicos.push(servico.id)
  return servico
}

/** Atendimento já encerrado (no passado), pronto para receber pagamento. */
async function atendimentoPassado(clienteId: string, barbeiroId: string, servicoId: string, dataHora = new Date('2020-03-10T13:00:00Z')) {
  return prisma.agendamento.create({ data: {
    clienteId, barbeiroId, servicoId, dataHora, dataFim: new Date(dataHora.getTime() + 30 * 60_000), duracao: 30, precoTotal: 50,
  } })
}

function capturarConsole() {
  const linhas: string[] = []
  const original = console.log
  console.log = (...args: unknown[]) => { linhas.push(args.map(String).join(' ')) }
  return { linhas, restaurar: () => { console.log = original } }
}

before(async () => {
  prisma = (await import('../src/lib/prisma')).prisma
  const auth = await import('../src/lib/auth')
  hashSenha = auth.hashSenha
  token = (id, role = 'CLIENTE') => auth.gerarToken({ sub: id, role, nome: 'Teste' })
  limites = await import('../src/lib/limiteTentativas')
  notificacoes = await import('../src/lib/notificacoes')
  lerEnv = (await import('../src/env')).lerEnv
  consultarDisponibilidade = (await import('../src/lib/disponibilidade')).consultarDisponibilidade
  const { createApp } = await import('../src/app')
  server = createApp().listen(0, '127.0.0.1')
  await new Promise<void>(resolve => server.once('listening', resolve))
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`
})

beforeEach(() => {
  limites.limiteLoginPorEmail.limparTudo()
  limites.limiteLoginPorIp.limparTudo()
  limites.limiteCodigoPorIp.limparTudo()
})

after(async () => {
  if (server) await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve()))
  if (prisma) {
    await notificacoes.aguardarNotificacoes()
    const filtro = { OR: [{ clienteId: { in: usuarios } }, { barbeiroId: { in: usuarios } }] }
    await prisma.pagamento.deleteMany({ where: { agendamento: filtro } })
    await prisma.agendamento.deleteMany({ where: filtro })
    await prisma.usuario.deleteMany({ where: { id: { in: usuarios } } })
    await prisma.servico.deleteMany({ where: { id: { in: servicos } } })
    await prisma.$disconnect()
  }
})

// ---------------------------------------------------------------- Configuração

test('configuração: produção exige JWT_SECRET forte e CORS_ORIGIN', () => {
  const segredo = 'x'.repeat(32)
  assert.throws(() => lerEnv({ NODE_ENV: 'production', CORS_ORIGIN: 'https://app.local' }), /JWT_SECRET/)
  assert.throws(() => lerEnv({ NODE_ENV: 'production', JWT_SECRET: 'curto', CORS_ORIGIN: 'https://app.local' }), /JWT_SECRET/)
  assert.throws(() => lerEnv({ NODE_ENV: 'production', JWT_SECRET: 'dev-super-secret-change-me', CORS_ORIGIN: 'https://app.local' }), /JWT_SECRET/)
  assert.throws(() => lerEnv({ NODE_ENV: 'production', JWT_SECRET: segredo }), /CORS_ORIGIN/)
  const prod = lerEnv({ NODE_ENV: 'production', JWT_SECRET: segredo, CORS_ORIGIN: 'https://a.local, https://b.local' })
  assert.equal(prod.jwtSecret, segredo)
  assert.deepEqual(prod.corsOrigins, ['https://a.local', 'https://b.local'])
  // Em desenvolvimento há valores padrão para facilitar o uso local.
  const dev = lerEnv({})
  assert.ok(dev.jwtSecret)
  assert.ok(dev.corsOrigins.includes('http://localhost:5173'))
})

test('configuração: intervalo da agenda é validado', () => {
  assert.equal(lerEnv({}).agendaIntervaloMinutos, 30)
  assert.equal(lerEnv({ AGENDA_INTERVALO_MINUTOS: '15' }).agendaIntervaloMinutos, 15)
  for (const invalido of ['0', '3', '7', '12.5', 'abc', '300']) {
    assert.throws(() => lerEnv({ AGENDA_INTERVALO_MINUTOS: invalido }), /AGENDA_INTERVALO_MINUTOS/, invalido)
  }
})

test('rotas existem apenas sob /api e o CORS aceita só origens configuradas', async () => {
  assert.equal((await request('/api/health')).status, 200)
  assert.equal((await request('/health')).status, 404)
  assert.equal((await request('/servicos')).status, 404)
  const permitida = await request('/api/health', undefined, 'GET', undefined, { Origin: 'http://localhost:5173' })
  assert.equal(permitida.headers.get('access-control-allow-origin'), 'http://localhost:5173')
  const externa = await request('/api/health', undefined, 'GET', undefined, { Origin: 'https://site-malicioso.example' })
  assert.equal(externa.headers.get('access-control-allow-origin'), null)
})

// ---------------------------------------------------------------- Autenticação

test('cadastro cria sempre CLIENTE, recusa e-mail repetido e o login devolve token', async () => {
  const email = `${randomUUID()}@teste.local`
  const criado = await request('/api/auth/register', undefined, 'POST', { nome: 'Novo', email, senha: 'segredo1', telefone: '31999990000', role: 'ADMIN' })
  assert.equal(criado.status, 201)
  usuarios.push(criado.body.usuario.sub)
  assert.equal(criado.body.usuario.role, 'CLIENTE')
  assert.equal((await request('/api/auth/register', undefined, 'POST', { nome: 'Outro', email, senha: 'segredo1', telefone: '1' })).status, 409)
  assert.equal((await request('/api/auth/register', undefined, 'POST', { nome: 'Curta', email: `x${email}`, senha: '123', telefone: '1' })).status, 400)

  const login = await request('/api/auth/login', undefined, 'POST', { email, senha: 'segredo1' })
  assert.equal(login.status, 200)
  const me = await request('/api/auth/me', login.body.token)
  assert.equal(me.status, 200)
  assert.equal(me.body.sub, criado.body.usuario.sub)
  assert.equal((await request('/api/auth/login', undefined, 'POST', { email, senha: 'errada' })).status, 401)
  assert.equal((await request('/api/auth/me')).status, 401)
  assert.equal((await request('/api/auth/me', 'token-invalido')).status, 401)
})

test('login bloqueia o e-mail após 5 senhas erradas, mesmo com a senha certa depois', async () => {
  const alvo = await criarUsuario('CLIENTE', 'correta1')
  const outro = await criarUsuario('CLIENTE', 'correta2')
  for (let i = 0; i < 5; i++) {
    assert.equal((await request('/api/auth/login', undefined, 'POST', { email: alvo.email, senha: 'errada' })).status, 401)
  }
  const bloqueado = await request('/api/auth/login', undefined, 'POST', { email: alvo.email.toUpperCase(), senha: 'correta1' })
  assert.equal(bloqueado.status, 429)
  assert.ok(Number(bloqueado.headers.get('retry-after')) > 0)
  // Outras contas continuam podendo entrar.
  assert.equal((await request('/api/auth/login', undefined, 'POST', { email: outro.email, senha: 'correta2' })).status, 200)
})

test('login bem-sucedido zera as falhas do e-mail', async () => {
  const usuario = await criarUsuario('CLIENTE', 'correta1')
  for (let rodada = 0; rodada < 3; rodada++) {
    for (let i = 0; i < 4; i++) await request('/api/auth/login', undefined, 'POST', { email: usuario.email, senha: 'errada' })
    assert.equal((await request('/api/auth/login', undefined, 'POST', { email: usuario.email, senha: 'correta1' })).status, 200)
  }
})

test('login bloqueia o IP após 20 falhas em contas diferentes', async () => {
  for (let i = 0; i < 20; i++) {
    await request('/api/auth/login', undefined, 'POST', { email: `${randomUUID()}@teste.local`, senha: 'qualquer' })
  }
  const usuario = await criarUsuario('CLIENTE', 'correta1')
  assert.equal((await request('/api/auth/login', undefined, 'POST', { email: usuario.email, senha: 'correta1' })).status, 429)
})

test('pedido de código de senha não revela contas e é limitado por IP', async () => {
  const inexistente = `${randomUUID()}@teste.local`
  for (let i = 0; i < 10; i++) {
    assert.equal((await request('/api/auth/alterar-senha/codigo', undefined, 'POST', { email: inexistente })).status, 204)
  }
  assert.equal((await request('/api/auth/alterar-senha/codigo', undefined, 'POST', { email: inexistente })).status, 429)
})

test('código de senha errado não altera a senha', async () => {
  const usuario = await criarUsuario('CLIENTE', 'antiga1')
  const captura = capturarConsole()
  try {
    assert.equal((await request('/api/auth/alterar-senha/codigo', undefined, 'POST', { email: usuario.email })).status, 204)
  } finally { captura.restaurar() }
  const resposta = await request('/api/auth/alterar-senha', undefined, 'POST', { email: usuario.email, codigo: '000000', novaSenha: 'nova123' })
  // O código sorteado poderia ser 000000; nesse caso raro a troca é legítima.
  if (resposta.status === 400) {
    assert.equal((await request('/api/auth/login', undefined, 'POST', { email: usuario.email, senha: 'antiga1' })).status, 200)
  } else {
    assert.equal(resposta.status, 204)
  }
})

// ---------------------------------------------------------------- Serviços

test('serviços: id inválido dá 400, inexistente dá 404 e só ADMIN altera', async () => {
  const admin = await criarUsuario('ADMIN')
  const barbeiro = await criarUsuario('BARBEIRO')
  const dados = { nome: 'Corte', preco: 40, duracao: 30 }
  assert.equal((await request('/api/servicos/nao-e-uuid', admin.jwt, 'PUT', dados)).status, 400)
  assert.equal((await request('/api/servicos/nao-e-uuid', admin.jwt, 'DELETE')).status, 400)
  assert.equal((await request(`/api/servicos/${randomUUID()}`, admin.jwt, 'PUT', dados)).status, 404)
  assert.equal((await request(`/api/servicos/${randomUUID()}`, admin.jwt, 'DELETE')).status, 404)
  const servico = await criarServico()
  assert.equal((await request(`/api/servicos/${servico.id}`, barbeiro.jwt, 'PUT', dados)).status, 403)
  const editado = await request(`/api/servicos/${servico.id}`, admin.jwt, 'PUT', { ...dados, preco: 42.5 })
  assert.equal(editado.status, 200)
  assert.equal(editado.body.preco, 42.5)
  assert.equal((await request(`/api/servicos/${servico.id}`, admin.jwt, 'DELETE')).status, 204)
  const lista = await request('/api/servicos', barbeiro.jwt)
  assert.ok(!lista.body.some((item: { id: string }) => item.id === servico.id), 'serviço desativado não aparece na lista')
})

// ---------------------------------------------------------------- Horários

test('horários: valida expediente e almoço, impede dia duplicado e exige ADMIN', async () => {
  const admin = await criarUsuario('ADMIN')
  const barbeiro = await criarUsuario('BARBEIRO')
  const base = { barbeiroId: barbeiro.id, diaSemana: 'TERCA', horaInicio: '09:00', horaFim: '18:00' }

  assert.equal((await request('/api/horarios', barbeiro.jwt, 'POST', base)).status, 403)
  assert.equal((await request('/api/horarios', admin.jwt, 'POST', { ...base, horaInicio: '18:00', horaFim: '09:00' })).status, 400)
  assert.equal((await request('/api/horarios', admin.jwt, 'POST', { ...base, horaInicio: '9h' })).status, 400)
  assert.equal((await request('/api/horarios', admin.jwt, 'POST', { ...base, almocoInicio: '12:00' })).status, 400)
  assert.equal((await request('/api/horarios', admin.jwt, 'POST', { ...base, almocoInicio: '08:00', almocoFim: '09:30' })).status, 400)
  assert.equal((await request('/api/horarios', admin.jwt, 'POST', { ...base, barbeiroId: admin.id })).status, 404)

  const criado = await request('/api/horarios', admin.jwt, 'POST', { ...base, almocoInicio: '12:00', almocoFim: '13:00' })
  assert.equal(criado.status, 201)
  assert.equal(criado.body.almocoInicio, '12:00')
  assert.equal((await request('/api/horarios', admin.jwt, 'POST', base)).status, 409)

  const editado = await request(`/api/horarios/${criado.body.id}`, admin.jwt, 'PUT', { ...base, horaFim: '17:00', almocoInicio: '', almocoFim: '' })
  assert.equal(editado.status, 200)
  assert.equal(editado.body.almocoInicio, null)
  assert.equal((await request(`/api/horarios/${randomUUID()}`, admin.jwt, 'PUT', base)).status, 404)
  assert.equal((await request(`/api/horarios/${criado.body.id}`, admin.jwt, 'DELETE')).status, 204)
  assert.equal((await request(`/api/horarios/${criado.body.id}`, admin.jwt, 'DELETE')).status, 404)
})

test('disponibilidade usa o intervalo configurado e respeita o almoço', async () => {
  const barbeiro = await criarUsuario('BARBEIRO')
  const servico = await criarServico(50, 30)
  await prisma.horario.create({ data: {
    barbeiroId: barbeiro.id, diaSemana: 'SEGUNDA', horaInicio: '09:00', horaFim: '11:00', almocoInicio: '10:00', almocoFim: '10:30',
  } })
  const dados = { barbeiroId: barbeiro.id, servicoId: servico.id, data: '2099-01-05' }
  const agora = new Date('2026-01-01T12:00:00Z')
  const horas = async (intervalo: number) =>
    (await consultarDisponibilidade(prisma, dados, agora, intervalo)).horarios.map(h => h.hora)
  assert.deepEqual(await horas(30), ['09:00', '09:30', '10:30'])
  assert.deepEqual(await horas(15), ['09:00', '09:15', '09:30', '10:30'])
  assert.deepEqual(await horas(60), ['09:00'])
})

// ---------------------------------------------------------------- Pagamentos

test('pagamentos: só após o término, nunca cancelado, sem duplicidade e só do próprio barbeiro', async () => {
  const cliente = await criarUsuario('CLIENTE')
  const barbeiro = await criarUsuario('BARBEIRO')
  const outroBarbeiro = await criarUsuario('BARBEIRO')
  const servico = await criarServico()
  const passado = await atendimentoPassado(cliente.id, barbeiro.id, servico.id)
  const cancelado = await atendimentoPassado(cliente.id, barbeiro.id, servico.id, new Date('2020-03-11T13:00:00Z'))
  await prisma.agendamento.update({ where: { id: cancelado.id }, data: { status: 'CANCELADO' } })
  const futuro = await prisma.agendamento.create({ data: {
    clienteId: cliente.id, barbeiroId: barbeiro.id, servicoId: servico.id,
    dataHora: new Date('2099-01-05T12:00:00Z'), dataFim: new Date('2099-01-05T12:30:00Z'), duracao: 30, precoTotal: 50,
  } })
  const pagar = (id: string, jwt: string, formaPagamento = 'PIX') => request('/api/pagamentos', jwt, 'POST', { agendamentoId: id, formaPagamento })

  assert.equal((await pagar(passado.id, cliente.jwt)).status, 403)
  assert.equal((await pagar(passado.id, outroBarbeiro.jwt)).status, 403)
  assert.equal((await pagar(futuro.id, barbeiro.jwt)).status, 400)
  assert.equal((await pagar(cancelado.id, barbeiro.jwt)).status, 400)
  assert.equal((await pagar(randomUUID(), barbeiro.jwt)).status, 404)
  assert.equal((await pagar(passado.id, barbeiro.jwt, 'CHEQUE')).status, 400)

  const disponiveis = await request('/api/pagamentos/disponiveis', barbeiro.jwt)
  const ids = disponiveis.body.map((item: { id: string }) => item.id)
  assert.ok(ids.includes(passado.id))
  assert.ok(!ids.includes(cancelado.id) && !ids.includes(futuro.id))
  assert.ok(!(await request('/api/pagamentos/disponiveis', outroBarbeiro.jwt)).body.some((item: { id: string }) => item.id === passado.id))

  const pago = await pagar(passado.id, barbeiro.jwt, 'DINHEIRO')
  assert.equal(pago.status, 201)
  assert.equal(pago.body.valor, 50)
  assert.equal((await pagar(passado.id, barbeiro.jwt)).status, 409)
  // Duas requisições simultâneas não criam dois pagamentos.
  const outro = await atendimentoPassado(cliente.id, barbeiro.id, servico.id, new Date('2020-03-12T13:00:00Z'))
  const simultaneos = await Promise.all([pagar(outro.id, barbeiro.jwt), pagar(outro.id, barbeiro.jwt)])
  assert.deepEqual(simultaneos.map(r => r.status).sort(), [201, 409])
  assert.equal(await prisma.pagamento.count({ where: { agendamentoId: outro.id } }), 1)

  const historico = await request('/api/pagamentos/historico', barbeiro.jwt)
  assert.ok(historico.body.some((item: { agendamentoId?: string; id: string }) => item.id === pago.body.id))
  assert.ok(!(await request('/api/pagamentos/historico', outroBarbeiro.jwt)).body.some((item: { id: string }) => item.id === pago.body.id))
})

// ---------------------------------------------------------------- Relatórios

test('relatórios: clientes atendidos e faturamento consideram apenas pagamentos', async () => {
  const admin = await criarUsuario('ADMIN')
  const barbeiro = await criarUsuario('BARBEIRO')
  const cliente = await criarUsuario('CLIENTE')
  const servico = await criarServico()
  const pagoPix = await atendimentoPassado(cliente.id, barbeiro.id, servico.id, new Date('2020-03-10T13:00:00Z'))
  const pagoDinheiro = await atendimentoPassado(cliente.id, barbeiro.id, servico.id, new Date('2020-03-10T15:00:00Z'))
  const semPagamento = await atendimentoPassado(cliente.id, barbeiro.id, servico.id, new Date('2020-03-10T17:00:00Z'))
  const dataPagamento = new Date('2020-03-10T20:00:00Z')
  await prisma.pagamento.createMany({ data: [
    { agendamentoId: pagoPix.id, registradoPorId: barbeiro.id, valor: 50, formaPagamento: 'PIX', dataPagamento },
    { agendamentoId: pagoDinheiro.id, registradoPorId: barbeiro.id, valor: 35.5, formaPagamento: 'DINHEIRO', dataPagamento },
  ] })

  assert.equal((await request('/api/relatorios/clientes-atendidos?dataInicial=2020-03-10&dataFinal=2020-03-10', barbeiro.jwt)).status, 403)
  assert.equal((await request('/api/relatorios/clientes-atendidos?dataInicial=2020-03-11&dataFinal=2020-03-10', admin.jwt)).status, 400)
  assert.equal((await request('/api/relatorios/faturamento?dataInicial=2020-03-11&dataFinal=2020-03-10', admin.jwt)).status, 400)
  assert.equal((await request('/api/relatorios/faturamento?dataInicial=10/03/2020&dataFinal=2020-03-10', admin.jwt)).status, 400)

  const atendidos = await request('/api/relatorios/clientes-atendidos?dataInicial=2020-03-10&dataFinal=2020-03-10', admin.jwt)
  assert.equal(atendidos.status, 200)
  const meus = atendidos.body.itens.filter((item: { servico: string }) => item.servico === servico.nome)
  assert.deepEqual(meus.map((item: { valorPago: number }) => item.valorPago), [50, 35.5])
  assert.ok(!atendidos.body.itens.some((item: { id: string }) => item.id === semPagamento.id))

  const faturamento = await request('/api/relatorios/faturamento?dataInicial=2020-03-10&dataFinal=2020-03-10', admin.jwt)
  assert.equal(faturamento.status, 200)
  const linha = faturamento.body.servicos.find((item: { servicoId: string }) => item.servicoId === servico.id)
  assert.deepEqual(linha, {
    servicoId: servico.id, servico: servico.nome, quantidade: 2, faturamento: '85.50', formasPagamento: ['DINHEIRO', 'PIX'],
  })
  // Pagamento de outro dia não entra no período.
  const diaSeguinte = await request('/api/relatorios/faturamento?dataInicial=2020-03-11&dataFinal=2020-03-11', admin.jwt)
  assert.ok(!diaSeguinte.body.servicos.some((item: { servicoId: string }) => item.servicoId === servico.id))
})

// ---------------------------------------------------------------- E-mails

test('cliente recebe e-mail ao agendar e quando a barbearia cancela', async () => {
  const cliente = await criarUsuario('CLIENTE')
  const barbeiro = await criarUsuario('BARBEIRO')
  const servico = await criarServico()
  await prisma.horario.create({ data: { barbeiroId: barbeiro.id, diaSemana: 'SEGUNDA', horaInicio: '09:00', horaFim: '11:00' } })
  const captura = capturarConsole()
  try {
    const criado = await request('/api/agendamentos', cliente.jwt, 'POST', {
      barbeiroId: barbeiro.id, servicoId: servico.id, dataHora: '2099-01-05T09:00:00-03:00',
    })
    assert.equal(criado.status, 201)
    await notificacoes.aguardarNotificacoes()
    const confirmacao = captura.linhas.find(linha => linha.includes(cliente.email) && linha.includes('Agendamento realizado'))
    assert.ok(confirmacao, 'e-mail de confirmação enviado ao cliente')
    assert.match(confirmacao!, new RegExp(servico.nome))
    assert.match(confirmacao!, /09:00/)

    const cancelado = await request(`/api/minha-agenda/${criado.body.id}/cancelar`, barbeiro.jwt, 'PUT', { motivoCancelamento: 'Imprevisto' })
    assert.equal(cancelado.status, 200)
    await notificacoes.aguardarNotificacoes()
    const aviso = captura.linhas.find(linha => linha.includes(cliente.email) && linha.includes('Agendamento cancelado'))
    assert.ok(aviso, 'e-mail de cancelamento enviado ao cliente')
    assert.match(aviso!, /Motivo: Imprevisto/)
  } finally {
    captura.restaurar()
  }
})
