import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { randomUUID } from 'node:crypto'
import type { Server } from 'node:http'

if (!process.env.TEST_DATABASE_URL || !new URL(process.env.TEST_DATABASE_URL).pathname.endsWith('/req6_test')) {
  throw new Error('Defina TEST_DATABASE_URL apontando para um banco isolado chamado req6_test.')
}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL

let prisma: typeof import('../src/lib/prisma').prisma
let token: (id: string, role?: 'CLIENTE' | 'ADMIN' | 'BARBEIRO') => string
let server: Server
let base: string
const usuarios: string[] = []
const servicos: string[] = []

async function request(path: string, jwt?: string, method = 'GET', body?: unknown) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  // O fetch do Node tipa json() como unknown; o corpo é inspecionado livremente nas asserções.
  const corpo: any = response.status === 204 ? null : await response.json()
  return { status: response.status, body: corpo }
}

async function fixture() {
  const clienteId = randomUUID(), outroId = randomUUID(), barbeiroId = randomUUID()
  const clienteNome = `Cliente ${clienteId.slice(0, 8)}`
  const clienteTelefone = clienteId.replace(/\D/g, '').padEnd(11, '0').slice(0, 11)
  usuarios.push(clienteId, outroId, barbeiroId)
  await prisma.usuario.createMany({ data: [
    { id: clienteId, nome: clienteNome, email: `${clienteId}@teste.local`, telefone: clienteTelefone, senhaHash: 'unused', role: 'CLIENTE' },
    { id: outroId, nome: `Outro ${outroId.slice(0, 8)}`, email: `${outroId}@teste.local`, senhaHash: 'unused', role: 'CLIENTE' },
    { id: barbeiroId, nome: 'Barbeiro teste', email: `${barbeiroId}@teste.local`, senhaHash: 'unused', role: 'BARBEIRO' },
  ] })
  const servico = await prisma.servico.create({ data: { nome: 'Corte teste', preco: 45, duracao: 30 } })
  servicos.push(servico.id)
  await prisma.horario.create({ data: { barbeiroId, diaSemana: 'SEGUNDA', horaInicio: '09:00', horaFim: '11:00' } })
  // 2099-01-05 é segunda-feira; expectativas independem do relógio da máquina.
  return { clienteId, clienteNome, clienteTelefone, outroId, barbeiroId, servicoId: servico.id, jwt: token(clienteId),
    body: { barbeiroId, servicoId: servico.id, dataHora: '2099-01-05T09:00:00-03:00' },
    disponibilidade: `/api/barbeiros/disponibilidade?barbeiroId=${barbeiroId}&servicoId=${servico.id}&data=2099-01-05` }
}

before(async () => {
  prisma = (await import('../src/lib/prisma')).prisma
  const { gerarToken } = await import('../src/lib/auth')
  token = (id, role = 'CLIENTE') => gerarToken({ sub: id, role, nome: 'Teste' })
  const { createApp } = await import('../src/app')
  server = createApp().listen(0, '127.0.0.1')
  await new Promise<void>(resolve => server.once('listening', resolve))
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`
})

after(async () => {
  if (server) await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve()))
  if (prisma) {
    const exists = await prisma.$queryRaw<Array<{ exists: boolean }>>`SELECT to_regclass('public."Agendamento"') IS NOT NULL AS exists`
    if (exists[0].exists) {
      for (const id of usuarios) await prisma.$executeRaw`DELETE FROM "Agendamento" WHERE "cliente_id" = ${id}`
    }
    await prisma.usuario.deleteMany({ where: { id: { in: usuarios } } })
    await prisma.servico.deleteMany({ where: { id: { in: servicos } } })
    await prisma.$disconnect()
  }
})

test('cria, persiste, consulta, cancela com motivo e permite reutilizar o horário', async () => {
  const f = await fixture()
  const created = await request('/api/agendamentos', f.jwt, 'POST', { ...f.body, clienteId: f.outroId })
  assert.equal(created.status, 201)
  assert.equal(created.body.clienteId, f.clienteId)
  assert.equal(created.body.status, 'PENDENTE')
  assert.equal(created.body.precoTotal, 45)
  assert.equal(created.body.duracao, 30)
  const id = created.body.id
  const rows = await prisma.$queryRaw<Array<{ status: string }>>`SELECT status FROM "Agendamento" WHERE id = ${id}`
  assert.equal(rows[0].status, 'PENDENTE')
  const list = await request(`/api/agendamentos/cliente/${f.clienteId}`, f.jwt)
  assert.equal(list.status, 200)
  assert.equal(list.body[0].id, id)
  const detail = await request(`/api/agendamentos/${id}`, f.jwt)
  assert.equal(detail.body.servico.nome, 'Corte teste')
  assert.equal(detail.body.barbeiro.nome, 'Barbeiro teste')
  assert.equal(detail.body.dataHora, '2099-01-05T12:00:00.000Z')
  const occupied = await request(f.disponibilidade, f.jwt)
  assert.equal(occupied.status, 200)
  assert.deepEqual(occupied.body.horarios.map((h: { hora: string }) => h.hora), ['09:30', '10:00', '10:30'])
  // Mudanças de preço/duração no catálogo não alteram a contratação anterior.
  await prisma.servico.update({ where: { id: f.servicoId }, data: { preco: 99, duracao: 60 } })
  const historical = await request(`/api/agendamentos/${id}`, f.jwt)
  assert.equal(historical.body.precoTotal, 45)
  assert.equal(historical.body.duracao, 30)
  const cancelled = await request(`/api/agendamentos/${id}/cancelar`, f.jwt, 'PUT', { motivoCancelamento: '  Imprevisto pessoal  ' })
  assert.equal(cancelled.status, 200)
  assert.equal(cancelled.body.status, 'CANCELADO')
  assert.equal(cancelled.body.motivoCancelamento, 'Imprevisto pessoal')
  const persisted = await prisma.$queryRaw<Array<{ status: string; motivo_cancelamento: string }>>`SELECT status, motivo_cancelamento FROM "Agendamento" WHERE id = ${id}`
  assert.equal(persisted[0].motivo_cancelamento, 'Imprevisto pessoal')
  assert.equal(persisted[0].status, 'CANCELADO')
  assert.equal((await request(f.disponibilidade, f.jwt)).body.horarios[0].hora, '09:00')
  assert.equal((await request('/api/agendamentos', f.jwt, 'POST', f.body)).status, 201)
  // Repetir cancelamento não sobrescreve o motivo original.
  assert.equal((await request(`/api/agendamentos/${id}/cancelar`, f.jwt, 'PUT', {})).body.motivoCancelamento, 'Imprevisto pessoal')
})

test('nega acesso de outro cliente, sem token e perfis não clientes', async () => {
  const f = await fixture()
  assert.equal((await request('/api/agendamentos', undefined, 'POST', f.body)).status, 401)
  assert.equal((await request('/api/agendamentos', token(f.barbeiroId, 'BARBEIRO'), 'POST', f.body)).status, 403)
  const created = await request('/api/agendamentos', f.jwt, 'POST', f.body)
  assert.equal(created.status, 201)
  const other = token(f.outroId)
  assert.equal((await request(`/api/agendamentos/cliente/${f.clienteId}`, other)).status, 403)
  assert.equal((await request(`/api/agendamentos/${created.body.id}`, other)).status, 404)
  assert.equal((await request(`/api/agendamentos/${created.body.id}/cancelar`, other, 'PUT', {})).status, 404)
  assert.equal((await request(`/api/agendamentos/${created.body.id}`, f.jwt)).body.status, 'PENDENTE')
  assert.equal((await request(`/api/agendamentos/${randomUUID()}`, f.jwt)).status, 404)
})

test('rejeita datas inválidas/passadas, dias fechados, fora da jornada e serviço inativo', async () => {
  const f = await fixture()
  for (const dataHora of ['2020-01-01T09:00:00-03:00', '2099-01-06T09:00:00-03:00', '2099-01-05T10:45:00-03:00', '2099-01-05T09:01:00-03:00', '2099-02-30T09:00:00-03:00', 'nada']) {
    const result = await request('/api/agendamentos', f.jwt, 'POST', { ...f.body, dataHora })
    assert.ok([400, 409].includes(result.status), `${dataHora}: ${result.status}`)
  }
  const closed = await request(f.disponibilidade.replace('2099-01-05', '2099-01-06'), f.jwt)
  assert.equal(closed.status, 200)
  assert.deepEqual(closed.body.horarios, [])
  assert.equal((await request(f.disponibilidade.replace('2099-01-05', '2099-02-30'), f.jwt)).status, 400)
  assert.equal((await request(f.disponibilidade.replace(f.barbeiroId, f.clienteId), f.jwt)).status, 404)
  await prisma.servico.update({ where: { id: f.servicoId }, data: { ativo: false } })
  assert.equal((await request('/api/agendamentos', f.jwt, 'POST', f.body)).status, 404)
})

test('reservas simultâneas sobrepostas produzem exatamente um sucesso', async () => {
  const f = await fixture()
  const results = await Promise.all([
    request('/api/agendamentos', f.jwt, 'POST', f.body),
    request('/api/agendamentos', token(f.outroId), 'POST', { ...f.body, dataHora: '2099-01-05T09:15:00-03:00' }),
  ])
  assert.deepEqual(results.map(r => r.status).sort(), [201, 409])
})

test('catálogo de barbeiros para cliente omite contatos e senha e informa dias de atendimento', async () => {
  const f = await fixture()
  const result = await request('/api/barbeiros/agendamento', f.jwt)
  assert.equal(result.status, 200)
  const barbeiro = result.body.find((b: { id: string }) => b.id === f.barbeiroId)
  assert.deepEqual(Object.keys(barbeiro).sort(), ['diasAtendimento', 'id', 'nome'])
  assert.deepEqual(barbeiro.diasAtendimento, ['SEGUNDA'])
})

test('exige nova confirmação se preço ou duração diferirem do resumo do cliente', async () => {
  const f = await fixture()
  for (const esperados of [{ precoEsperado: 40, duracaoEsperada: 30 }, { precoEsperado: 45, duracaoEsperada: 20 }]) {
    const result = await request('/api/agendamentos', f.jwt, 'POST', { ...f.body, ...esperados })
    assert.equal(result.status, 409)
    assert.match(result.body.message, /serviço.*alterado/i)
  }
  const result = await request('/api/agendamentos', f.jwt, 'POST', { ...f.body, precoEsperado: 45, duracaoEsperada: 30 })
  assert.equal(result.status, 201)
})

test('exclusão de barbeiro preserva histórico e informa o impedimento ao administrador', async () => {
  const f = await fixture()
  const created = await request('/api/agendamentos', f.jwt, 'POST', f.body)
  assert.equal(created.status, 201)
  await request(`/api/agendamentos/${created.body.id}/cancelar`, f.jwt, 'PUT', {})
  const result = await request(`/api/barbeiros/${f.barbeiroId}`, token(f.outroId, 'ADMIN'), 'DELETE')
  assert.equal(result.status, 409)
  assert.match(result.body.message, /histórico/i)
  assert.equal((await request(`/api/agendamentos/${created.body.id}`, f.jwt)).body.status, 'CANCELADO')
  const livre = await fixture()
  assert.equal((await request(`/api/barbeiros/${livre.barbeiroId}`, token(f.outroId, 'ADMIN'), 'DELETE')).status, 204)
})

test('CONFIRMADO ocupa agenda, limites adjacentes são livres e cancelamento sem motivo libera', async () => {
  const f = await fixture()
  const created = await request('/api/agendamentos', f.jwt, 'POST', f.body)
  assert.equal(created.status, 201)
  await prisma.$executeRaw`UPDATE "Agendamento" SET status = 'CONFIRMADO' WHERE id = ${created.body.id}`
  assert.equal((await request('/api/agendamentos', token(f.outroId), 'POST', { ...f.body, dataHora: '2099-01-05T09:15:00-03:00' })).status, 409)
  assert.equal((await request('/api/agendamentos', token(f.outroId), 'POST', { ...f.body, dataHora: '2099-01-05T09:30:00-03:00' })).status, 201)
  const cancel = await request(`/api/agendamentos/${created.body.id}/cancelar`, f.jwt, 'PUT', {})
  assert.equal(cancel.body.motivoCancelamento, null)
  assert.equal((await request(f.disponibilidade, f.jwt)).body.horarios[0].hora, '09:00')
})

test('disponibilidade do mesmo dia exclui horários que já passaram em São Paulo', async () => {
  const f = await fixture()
  const { consultarDisponibilidade } = await import('../src/lib/disponibilidade')
  const result = await consultarDisponibilidade(prisma, { barbeiroId: f.barbeiroId, servicoId: f.servicoId, data: '2099-01-05' }, new Date('2099-01-05T12:15:00Z'))
  assert.deepEqual(result.horarios.map(h => h.hora), ['09:30', '10:00', '10:30'])
})

test('disponibilidade não oferece horários que invadem o almoço do barbeiro', async () => {
  const f = await fixture()
  await prisma.horario.updateMany({ where: { barbeiroId: f.barbeiroId }, data: { almocoInicio: '10:00', almocoFim: '10:30' } })
  const res = await request(f.disponibilidade, f.jwt)
  assert.deepEqual(res.body.horarios.map((h: { hora: string }) => h.hora), ['09:00', '09:30', '10:30'])
  assert.equal((await request('/api/agendamentos', f.jwt, 'POST', { ...f.body, dataHora: '2099-01-05T09:45:00-03:00' })).status, 409)
})

test('horário rejeita almoço fora do expediente ou incompleto', async () => {
  const f = await fixture()
  const admin = token(f.clienteId, 'ADMIN')
  const base = { barbeiroId: f.barbeiroId, diaSemana: 'TERCA', horaInicio: '09:00', horaFim: '18:00' }
  assert.equal((await request('/api/horarios', admin, 'POST', { ...base, almocoInicio: '12:00' })).status, 400)
  assert.equal((await request('/api/horarios', admin, 'POST', { ...base, almocoInicio: '08:00', almocoFim: '09:30' })).status, 400)
  const criado = await request('/api/horarios', admin, 'POST', { ...base, almocoInicio: '12:00', almocoFim: '13:00' })
  assert.equal(criado.status, 201)
  assert.equal(criado.body.almocoInicio, '12:00')
  const semAlmoco = await request(`/api/horarios/${criado.body.id}`, admin, 'PUT', { ...base, almocoInicio: '', almocoFim: '' })
  assert.equal(semAlmoco.body.almocoInicio, null)
})

test('alterar senha exige o código enviado por e-mail', async () => {
  const { hashSenha } = await import('../src/lib/auth')
  const id = randomUUID()
  usuarios.push(id)
  const email = `${id}@teste.local`
  await prisma.usuario.create({ data: { id, nome: 'Senha teste', email, senhaHash: await hashSenha('antiga1'), role: 'CLIENTE' } })

  // Não revela se o e-mail existe.
  assert.equal((await request('/api/auth/alterar-senha/codigo', undefined, 'POST', { email: `nao-existe-${id}@teste.local` })).status, 204)
  assert.equal((await request('/api/auth/alterar-senha/codigo', undefined, 'POST', { email })).status, 204)
  assert.ok(await prisma.codigoRedefinicaoSenha.findUnique({ where: { usuarioId: id } }))

  // Sem código ou com código errado, a senha não muda.
  assert.equal((await request('/api/auth/alterar-senha', undefined, 'POST', { email, novaSenha: 'nova123' })).status, 400)
  // O código real só chega por e-mail; fixamos um conhecido para o teste.
  await prisma.codigoRedefinicaoSenha.update({ where: { usuarioId: id }, data: { codigoHash: await hashSenha('123456') } })
  assert.equal((await request('/api/auth/alterar-senha', undefined, 'POST', { email, codigo: '000000', novaSenha: 'nova123' })).status, 400)
  assert.equal((await request('/api/auth/login', undefined, 'POST', { email, senha: 'antiga1' })).status, 200)

  assert.equal((await request('/api/auth/alterar-senha', undefined, 'POST', { email, codigo: '123456', novaSenha: 'nova123' })).status, 204)
  assert.equal((await request('/api/auth/login', undefined, 'POST', { email, senha: 'antiga1' })).status, 401)
  assert.equal((await request('/api/auth/login', undefined, 'POST', { email, senha: 'nova123' })).status, 200)
  // O código é de uso único.
  assert.equal((await request('/api/auth/alterar-senha', undefined, 'POST', { email, codigo: '123456', novaSenha: 'outra99' })).status, 400)
})

test('código de alteração de senha bloqueia após 5 tentativas erradas', async () => {
  const { hashSenha } = await import('../src/lib/auth')
  const id = randomUUID()
  usuarios.push(id)
  const email = `${id}@teste.local`
  await prisma.usuario.create({ data: { id, nome: 'Senha teste', email, senhaHash: await hashSenha('antiga1'), role: 'CLIENTE' } })
  await prisma.codigoRedefinicaoSenha.create({ data: { usuarioId: id, codigoHash: await hashSenha('123456'), expiraEm: new Date(Date.now() + 60_000) } })
  for (let i = 0; i < 5; i++) {
    assert.equal((await request('/api/auth/alterar-senha', undefined, 'POST', { email, codigo: '999999', novaSenha: 'nova123' })).status, 400)
  }
  assert.equal((await request('/api/auth/alterar-senha', undefined, 'POST', { email, codigo: '123456', novaSenha: 'nova123' })).status, 400)
})

test('equipe busca clientes por nome ou telefone sem expor dados sensiveis', async () => {
  const f = await fixture()
  for (const busca of [f.clienteNome, f.clienteTelefone.slice(-6)]) {
    const result = await request(`/api/clientes?busca=${encodeURIComponent(busca)}`, token(f.barbeiroId, 'BARBEIRO'))
    assert.equal(result.status, 200)
    assert.deepEqual(result.body, [{ id: f.clienteId, nome: f.clienteNome, telefone: f.clienteTelefone }])
  }
  assert.equal((await request('/api/clientes?busca=Cliente', f.jwt)).status, 403)
})

test('barbeiro agenda para cliente com observacao e o registro aparece na agenda selecionada', async () => {
  const f = await fixture()
  const created = await request('/api/agendamentos/interno', token(f.barbeiroId, 'BARBEIRO'), 'POST', {
    clienteId: f.clienteId,
    ...f.body,
    observacoes: '  Agendado presencialmente na recepcao  ',
    precoEsperado: 45,
    duracaoEsperada: 30,
  })
  assert.equal(created.status, 201)
  assert.equal(created.body.cliente.id, f.clienteId)
  assert.equal(created.body.cliente.telefone, f.clienteTelefone)
  assert.equal(created.body.observacoes, 'Agendado presencialmente na recepcao')

  const agenda = await request(`/api/minha-agenda?data=2099-01-05&barbeiroId=${f.barbeiroId}`, token(f.outroId, 'ADMIN'))
  assert.equal(agenda.status, 200)
  assert.equal(agenda.body[0].id, created.body.id)
  assert.equal(agenda.body[0].cliente.nome, f.clienteNome)
  assert.equal(agenda.body[0].observacoes, 'Agendado presencialmente na recepcao')
})

test('agendamento interno rejeita cliente autenticado e cliente selecionado inexistente', async () => {
  const f = await fixture()
  assert.equal((await request('/api/agendamentos/interno', f.jwt, 'POST', { clienteId: f.clienteId, ...f.body })).status, 403)
  const result = await request('/api/agendamentos/interno', token(f.outroId, 'ADMIN'), 'POST', {
    clienteId: randomUUID(),
    ...f.body,
  })
  assert.equal(result.status, 404)
  assert.match(result.body.message, /cliente/i)
})

test('RF10 combina filtros, busca nome e telefone com máscara e respeita o dia de São Paulo', async () => {
  const f = await fixture()
  const outro = await fixture()
  const admin = token(f.outroId, 'ADMIN')
  const telefone = f.clienteTelefone
  await prisma.usuario.update({ where: { id: f.clienteId }, data: {
    telefone: `(${telefone.slice(0, 2)}) ${telefone.slice(2, 7)}-${telefone.slice(7)}`,
  } })
  const criar = (dataHora: string, status: 'PENDENTE' | 'CONFIRMADO' | 'CANCELADO') => prisma.agendamento.create({
    data: { clienteId: f.clienteId, barbeiroId: f.barbeiroId, servicoId: f.servicoId,
      dataHora: new Date(dataHora), dataFim: new Date(new Date(dataHora).getTime() + 1_800_000),
      duracao: 30, precoTotal: 45, status },
  })
  const primeiro = await criar('2088-02-29T00:00:00-03:00', 'PENDENTE')
  const ultimo = await criar('2088-02-29T23:59:00-03:00', 'CONFIRMADO')
  const anterior = await criar('2088-02-28T23:59:00-03:00', 'CANCELADO')
  const seguinte = await criar('2088-03-01T00:00:00-03:00', 'PENDENTE')
  const ids = [primeiro, ultimo, anterior, seguinte].map(item => item.id).sort()
  const consultar = async (filtros: Record<string, string>) => {
    const result = await request(`/api/agendamentos/consulta?${new URLSearchParams(filtros)}`, admin)
    assert.equal(result.status, 200)
    return result.body as Array<{ id: string; status: string; dataHora: string }>
  }
  for (const filtros of [
    { cliente: f.clienteNome.toLowerCase() }, { cliente: telefone },
    { cliente: `(${telefone.slice(0, 2)}) ${telefone.slice(2, 7)}-${telefone.slice(7)}` },
    { barbeiroId: f.barbeiroId }, { servicoId: f.servicoId },
  ] as Array<Record<string, string>>) {
    assert.deepEqual((await consultar(filtros)).map(item => item.id).sort(), ids)
  }
  assert.deepEqual((await consultar({ data: '2088-02-29' })).map(item => item.id), [primeiro.id, ultimo.id])
  for (const status of ['PENDENTE', 'CONFIRMADO', 'CANCELADO']) {
    const result = await consultar({ status })
    assert.ok(result.length)
    assert.ok(result.every(item => item.status === status))
  }
  assert.deepEqual((await consultar({ cliente: f.clienteNome, data: '2088-02-29',
    barbeiroId: f.barbeiroId, servicoId: f.servicoId, status: 'CONFIRMADO',
  })).map(item => item.id), [ultimo.id])
  assert.deepEqual(await consultar({ cliente: f.clienteNome, barbeiroId: outro.barbeiroId }), [])
  const inicial = await consultar({})
  assert.ok(ids.every(id => inicial.some(item => item.id === id)))
  assert.deepEqual(inicial.map(item => item.dataHora), inicial.map(item => item.dataHora).sort())
})

test('RF10 detalhes preservam valores contratados, observações e cancelamento sem expor senha', async () => {
  const f = await fixture()
  const admin = token(f.outroId, 'ADMIN')
  const created = await request('/api/agendamentos/interno', admin, 'POST', {
    clienteId: f.clienteId, ...f.body, observacoes: 'Atendimento na recepção',
  })
  assert.equal(created.status, 201)
  await request(`/api/agendamentos/${created.body.id}/cancelar`, f.jwt, 'PUT', { motivoCancelamento: 'Imprevisto' })
  await prisma.servico.update({ where: { id: f.servicoId }, data: { ativo: false, preco: 120, duracao: 90, descricao: 'Descrição cadastrada' } })
  const result = await request(`/api/agendamentos/consulta/${created.body.id}`, admin)
  assert.equal(result.status, 200)
  assert.equal(result.body.id, created.body.id)
  assert.equal(result.body.cliente.id, f.clienteId)
  assert.equal(result.body.cliente.email, `${f.clienteId}@teste.local`)
  assert.equal(result.body.barbeiro.id, f.barbeiroId)
  assert.equal(result.body.servico.descricao, 'Descrição cadastrada')
  assert.equal(result.body.servico.ativo, false)
  assert.equal(result.body.precoTotal, 45)
  assert.equal(result.body.duracao, 30)
  assert.equal(result.body.observacoes, 'Atendimento na recepção')
  assert.equal(result.body.motivoCancelamento, 'Imprevisto')
  assert.equal(result.body.status, 'CANCELADO')
  assert.equal(result.body.pagamento, null)
  assert.ok(result.body.createdAt && result.body.updatedAt && result.body.dataFim)
  assert.ok(!JSON.stringify(result.body).includes('senhaHash'))
  try {
    await prisma.pagamento.create({ data: {
      agendamentoId: created.body.id, registradoPorId: f.outroId, valor: 45, formaPagamento: 'PIX',
    } })
    const pago = await request(`/api/agendamentos/consulta/${created.body.id}`, admin)
    assert.equal(pago.body.pagamento.valor, 45)
    assert.equal(pago.body.pagamento.formaPagamento, 'PIX')
    assert.equal(pago.body.pagamento.registradoPor.id, f.outroId)
    assert.ok(pago.body.pagamento.dataPagamento)
  } finally {
    await prisma.pagamento.deleteMany({ where: { agendamentoId: created.body.id } })
  }
  const opcoes = await request('/api/agendamentos/consulta/filtros', admin)
  assert.deepEqual(opcoes.body.status, ['PENDENTE', 'CONFIRMADO', 'CONCLUIDO', 'CANCELADO'])
  assert.ok(opcoes.body.servicos.some((item: { id: string; ativo: boolean }) => item.id === f.servicoId && !item.ativo))
  assert.equal((await request(`/api/agendamentos/consulta/${randomUUID()}`, admin)).status, 404)
  // A consulta não modifica o registro nem amplia as permissões de escrita do ADMIN.
  assert.equal((await request(`/api/agendamentos/${created.body.id}/cancelar`, admin, 'PUT', {})).status, 403)
  const persisted = await prisma.agendamento.findUniqueOrThrow({ where: { id: created.body.id } })
  assert.equal(persisted.updatedAt.toISOString(), result.body.updatedAt)
})

test('barbeiro registra pagamento só dos próprios atendimentos e vê apenas os seus', async () => {
  const f = await fixture()
  const outroBarbeiroId = randomUUID()
  usuarios.push(outroBarbeiroId)
  await prisma.usuario.create({ data: { id: outroBarbeiroId, nome: 'Outro barbeiro', email: `${outroBarbeiroId}@teste.local`, senhaHash: 'unused', role: 'BARBEIRO' } })
  const atendimento = (barbeiroId: string, inicio: string) => prisma.agendamento.create({ data: {
    clienteId: f.clienteId, barbeiroId, servicoId: f.servicoId, duracao: 30, precoTotal: 45,
    dataHora: new Date(`${inicio}-03:00`), dataFim: new Date(new Date(`${inicio}-03:00`).getTime() + 30 * 60_000),
  } })
  const meu = await atendimento(f.barbeiroId, '2020-01-06T09:00:00')
  const deOutro = await atendimento(outroBarbeiroId, '2020-01-06T10:00:00')
  const jwt = token(f.barbeiroId, 'BARBEIRO')
  try {
    const disponiveis = await request('/api/pagamentos/disponiveis', jwt)
    assert.equal(disponiveis.status, 200)
    const ids = disponiveis.body.map((a: { id: string }) => a.id)
    assert.ok(ids.includes(meu.id))
    assert.ok(!ids.includes(deOutro.id))

    assert.equal((await request('/api/pagamentos', jwt, 'POST', { agendamentoId: deOutro.id, formaPagamento: 'PIX' })).status, 403)
    const pago = await request('/api/pagamentos', jwt, 'POST', { agendamentoId: meu.id, formaPagamento: 'DINHEIRO' })
    assert.equal(pago.status, 201)
    assert.equal(pago.body.valor, 45)
    assert.equal((await request('/api/pagamentos', jwt, 'POST', { agendamentoId: meu.id, formaPagamento: 'PIX' })).status, 409)

    const persistido = await prisma.pagamento.findUniqueOrThrow({ where: { agendamentoId: meu.id } })
    assert.equal(persistido.registradoPorId, f.barbeiroId)

    // O pagamento de outro barbeiro não aparece no histórico deste.
    await prisma.pagamento.create({ data: { agendamentoId: deOutro.id, registradoPorId: outroBarbeiroId, valor: 45, formaPagamento: 'PIX' } })
    const historico = await request('/api/pagamentos/historico', jwt)
    assert.equal(historico.status, 200)
    assert.deepEqual(historico.body.map((p: { id: string }) => p.id), [persistido.id])

    const detalhes = await request(`/api/agendamentos/consulta/${meu.id}`, token(f.outroId, 'ADMIN'))
    assert.equal(detalhes.body.pagamento.registradoPor.id, f.barbeiroId)

    assert.equal((await request('/api/pagamentos/disponiveis', f.jwt)).status, 403)
  } finally {
    await prisma.pagamento.deleteMany({ where: { agendamentoId: { in: [meu.id, deOutro.id] } } })
  }
})

test('barbeiro confirma, conclui e cancela os próprios atendimentos com transições válidas', async () => {
  const f = await fixture()
  const barbeiro = token(f.barbeiroId, 'BARBEIRO')
  const futuro = (await request('/api/agendamentos', f.jwt, 'POST', f.body)).body
  const passado = await prisma.agendamento.create({ data: {
    clienteId: f.clienteId, barbeiroId: f.barbeiroId, servicoId: f.servicoId,
    dataHora: new Date('2020-01-06T12:00:00Z'), dataFim: new Date('2020-01-06T12:30:00Z'), duracao: 30, precoTotal: 45,
  } })

  // Futuro: confirma, não pode concluir antes do início, não confirma duas vezes.
  const confirmado = await request(`/api/minha-agenda/${futuro.id}/confirmar`, barbeiro, 'PUT')
  assert.equal(confirmado.status, 200)
  assert.equal(confirmado.body.status, 'CONFIRMADO')
  assert.equal((await request(`/api/minha-agenda/${futuro.id}/confirmar`, barbeiro, 'PUT')).status, 409)
  assert.equal((await request(`/api/minha-agenda/${futuro.id}/concluir`, barbeiro, 'PUT')).status, 409)

  // Passado: não pode ser confirmado, mas pode ser concluído; concluído não pode ser cancelado.
  assert.equal((await request(`/api/minha-agenda/${passado.id}/confirmar`, barbeiro, 'PUT')).status, 409)
  const concluido = await request(`/api/minha-agenda/${passado.id}/concluir`, barbeiro, 'PUT')
  assert.equal(concluido.status, 200)
  assert.equal(concluido.body.status, 'CONCLUIDO')
  assert.equal((await request(`/api/minha-agenda/${passado.id}/cancelar`, barbeiro, 'PUT', {})).status, 409)
  assert.equal((await request(`/api/agendamentos/${passado.id}/cancelar`, f.jwt, 'PUT', {})).body.status, 'CONCLUIDO')

  // Cancelamento pelo profissional grava o motivo e libera o horário.
  const cancelado = await request(`/api/minha-agenda/${futuro.id}/cancelar`, barbeiro, 'PUT', { motivoCancelamento: '  Profissional doente ' })
  assert.equal(cancelado.status, 200)
  assert.equal(cancelado.body.status, 'CANCELADO')
  assert.equal(cancelado.body.motivoCancelamento, 'Profissional doente')
  assert.equal((await request(f.disponibilidade, f.jwt)).body.horarios[0].hora, '09:00')
})

test('somente o barbeiro responsável ou o administrador alteram o status', async () => {
  const f = await fixture()
  const outroBarbeiroId = randomUUID()
  usuarios.push(outroBarbeiroId)
  await prisma.usuario.create({ data: { id: outroBarbeiroId, nome: 'Outro barbeiro', email: `${outroBarbeiroId}@teste.local`, senhaHash: 'unused', role: 'BARBEIRO' } })
  const criado = (await request('/api/agendamentos', f.jwt, 'POST', f.body)).body
  assert.equal((await request(`/api/minha-agenda/${criado.id}/confirmar`, token(outroBarbeiroId, 'BARBEIRO'), 'PUT')).status, 403)
  assert.equal((await request(`/api/minha-agenda/${criado.id}/confirmar`, f.jwt, 'PUT')).status, 403)
  assert.equal((await request(`/api/minha-agenda/${criado.id}/confirmar`, undefined, 'PUT')).status, 401)
  assert.equal((await request(`/api/minha-agenda/${randomUUID()}/confirmar`, token(f.barbeiroId, 'BARBEIRO'), 'PUT')).status, 404)
  const admin = await request(`/api/minha-agenda/${criado.id}/cancelar`, token(randomUUID(), 'ADMIN'), 'PUT', {})
  assert.equal(admin.status, 200)
  assert.equal(admin.body.status, 'CANCELADO')
  assert.equal(admin.body.motivoCancelamento, null)
})

test('registrar o pagamento conclui o atendimento e impede o cancelamento', async () => {
  const f = await fixture()
  const barbeiro = token(f.barbeiroId, 'BARBEIRO')
  const passado = await prisma.agendamento.create({ data: {
    clienteId: f.clienteId, barbeiroId: f.barbeiroId, servicoId: f.servicoId,
    dataHora: new Date('2020-01-06T12:00:00Z'), dataFim: new Date('2020-01-06T12:30:00Z'), duracao: 30, precoTotal: 45,
  } })
  try {
    const pago = await request('/api/pagamentos', barbeiro, 'POST', { agendamentoId: passado.id, formaPagamento: 'PIX' })
    assert.equal(pago.status, 201)
    const rows = await prisma.$queryRaw<Array<{ status: string }>>`SELECT status FROM "Agendamento" WHERE id = ${passado.id}`
    assert.equal(rows[0].status, 'CONCLUIDO')
    assert.equal((await request(`/api/minha-agenda/${passado.id}/cancelar`, barbeiro, 'PUT', {})).status, 409)
  } finally {
    await prisma.pagamento.deleteMany({ where: { agendamentoId: passado.id } })
  }
})

test('preço do serviço é Decimal: aceita centavos e rejeita mais de duas casas', async () => {
  const admin = token(randomUUID(), 'ADMIN')
  // 0.1 + 0.2 chega como 0.30000000000000004 e é gravado exatamente como 0.30.
  const somado = await request('/api/servicos', admin, 'POST', { nome: 'Serviço somado', preco: 0.1 + 0.2, duracao: 30 })
  assert.equal(somado.status, 201)
  servicos.push(somado.body.id)
  assert.equal(somado.body.preco, 0.3)
  const ok = await request('/api/servicos', admin, 'POST', { nome: 'Serviço decimal', preco: 39.9, duracao: 30 })
  assert.equal(ok.status, 201)
  servicos.push(ok.body.id)
  assert.equal(ok.body.preco, 39.9)
  assert.equal((await request('/api/servicos', admin, 'POST', { nome: 'Serviço x', preco: 10.123, duracao: 30 })).status, 400)
})
