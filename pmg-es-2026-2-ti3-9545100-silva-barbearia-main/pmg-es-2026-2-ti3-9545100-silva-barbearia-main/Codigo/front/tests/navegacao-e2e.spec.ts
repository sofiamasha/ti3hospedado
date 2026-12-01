import { test, expect, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { PrismaClient } from '../../back/node_modules/@prisma/client/default.js'
import bcrypt from '../../back/node_modules/bcryptjs/index.js'

// Testes de usabilidade e navegação ponta a ponta: guardas de rota, menus por perfil,
// links entre telas públicas, responsividade e a jornada completa admin → cliente → barbeiro.
// Verificações de usabilidade usam expect.soft para que uma execução liste todos os problemas.

const prisma = new PrismaClient({ datasourceUrl: process.env.TEST_DATABASE_URL })
type Role = 'ADMIN' | 'BARBEIRO' | 'CLIENTE'

const ROTAS_PROTEGIDAS = ['/', '/meus-dados', '/catalogo', '/horarios-disponiveis', '/agendamento', '/agendamentos',
  '/minha-agenda', '/agendar-cliente', '/pagamentos', '/servicos', '/horarios', '/barbeiros', '/clientes', '/consultar-agendamentos']

// Título que identifica cada tela ao chegar nela.
const TITULO: Record<string, string> = {
  '/catalogo': 'Catálogo de Serviços',
  '/agendamento': 'Agendamento de Atendimento',
  '/agendamentos': 'Meus agendamentos',
  '/horarios-disponiveis': 'Consultar Horários',
  '/minha-agenda': 'Minha Agenda',
  '/agendar-cliente': 'Agendar Horário para Cliente',
  '/pagamentos': 'Registrar Pagamento',
  '/servicos': 'Cadastrar Serviço',
  '/horarios': 'Gerenciar Horários dos Barbeiros',
  '/barbeiros': 'Gerenciar Barbeiros',
  '/clientes': 'Gerenciamento de Clientes',
  '/consultar-agendamentos': 'Consultar Agendamentos',
  '/meus-dados': 'Meus Dados',
}

// Links esperados no cabeçalho de cada perfil e as rotas que ele não pode abrir.
const PERFIS: Record<Role, { links: Array<[string, string]>; proibidas: string[] }> = {
  CLIENTE: {
    links: [['Catálogo', '/catalogo'], ['Agendamento', '/agendamento'], ['Editar dados', '/meus-dados']],
    proibidas: ['/minha-agenda', '/agendar-cliente', '/pagamentos', '/servicos', '/horarios', '/barbeiros', '/clientes', '/consultar-agendamentos'],
  },
  BARBEIRO: {
    links: [['Catálogo', '/catalogo'], ['Minha Agenda', '/minha-agenda'], ['Agendar cliente', '/agendar-cliente'],
      ['Pagamentos', '/pagamentos'], ['Editar dados', '/meus-dados']],
    proibidas: ['/agendamento', '/agendamentos', '/servicos', '/horarios', '/barbeiros', '/clientes', '/consultar-agendamentos'],
  },
  ADMIN: {
    links: [['Consultar Agendamentos', '/consultar-agendamentos'], ['Serviços', '/servicos'], ['Horários', '/horarios'],
      ['Barbeiros', '/barbeiros'], ['Clientes', '/clientes'], ['Pagamentos', '/pagamentos'], ['Catálogo', '/catalogo'],
      ['Agendar cliente', '/agendar-cliente'], ['Editar dados', '/meus-dados']],
    proibidas: ['/agendamento', '/agendamentos'],
  },
}

const TODOS_LINKS = [...new Set(Object.values(PERFIS).flatMap(p => p.links.map(([nome]) => nome)))]

// O React Router troca de tela dentro de uma transição: a URL muda antes da tela nova
// aparecer. Esperar um elemento exclusivo da tela evita preencher a tela anterior.
async function naTelaDeLogin(page: Page) {
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible()
}

async function entrar(page: Page, email: string, senha: string) {
  await page.goto('/login')
  await naTelaDeLogin(page)
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Senha', { exact: true }).fill(senha)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
}

async function sair(page: Page) {
  await page.getByRole('button', { name: 'Sair', exact: true }).click()
  await naTelaDeLogin(page)
}

async function semRolagemHorizontal(page: Page, tela: string) {
  const cabe = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
  expect.soft(cabe, `${tela} não deve ter rolagem horizontal em ${page.viewportSize()?.width}px`).toBe(true)
}

function proximaSegunda() {
  const dia = new Date()
  dia.setUTCDate(dia.getUTCDate() + ((8 - dia.getUTCDay()) % 7 || 7))
  return dia.toISOString().slice(0, 10)
}

async function criarUsuario(role: Role, suffix: string) {
  return prisma.usuario.create({
    data: { nome: `${role} ${suffix.slice(0, 8)}`, email: `${role.toLowerCase()}-${suffix}@teste.local`, telefone: '(31) 90000-0000',
      senhaHash: await bcrypt.hash('teste123', 4), role },
  })
}

test('visitante: rotas protegidas exigem login e telas públicas se interligam', async ({ page }) => {
  const suffix = randomUUID()
  const cliente = await criarUsuario('CLIENTE', suffix)
  try {
    for (const rota of [...ROTAS_PROTEGIDAS, '/rota-inexistente']) {
      await page.goto(rota)
      await expect(page, `${rota} sem sessão deve ir para o login`).toHaveURL(/\/login$/)
    }

    await page.goto('/login')
    await expect(page.getByLabel('E-mail')).toBeFocused()
    await semRolagemHorizontal(page, '/login')
    await page.getByRole('link', { name: 'Registrar novo usuário' }).click()
    await expect(page.getByRole('button', { name: 'Cadastrar', exact: true })).toBeVisible()
    await expect(page).toHaveURL(/\/registrar$/)
    await semRolagemHorizontal(page, '/registrar')
    await page.getByRole('link', { name: 'Entrar', exact: true }).click()
    await page.getByRole('link', { name: 'Alterar senha' }).click()
    await expect(page.getByRole('button', { name: 'Enviar código' })).toBeVisible()
    await expect(page).toHaveURL(/\/alterar-senha$/)
    await semRolagemHorizontal(page, '/alterar-senha')
    await page.getByRole('link', { name: 'Voltar para o login' }).click()
    await naTelaDeLogin(page)

    // Senha errada: mensagem clara, continua no login e mantém o e-mail digitado.
    await page.getByLabel('E-mail').fill(cliente.email)
    await page.getByLabel('Senha', { exact: true }).fill('errada1')
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(page.getByText('E-mail ou senha inválidos')).toBeVisible()
    await expect.soft(page.getByRole('alert'), 'erro de login deve ser anunciado a leitores de tela (role="alert")').toBeVisible()
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByLabel('E-mail')).toHaveValue(cliente.email)

    // Teclado: Enter no campo de senha envia o formulário.
    await page.getByLabel('Senha', { exact: true }).fill('teste123')
    await page.getByLabel('Senha', { exact: true }).press('Enter')
    await expect(page.getByRole('heading', { name: `Olá, ${cliente.nome}!` })).toBeVisible()
    await sair(page)

    // Link direto: após o login o usuário volta para a tela que tentou abrir.
    await page.goto('/catalogo')
    await naTelaDeLogin(page)
    await page.getByLabel('E-mail').fill(cliente.email)
    await page.getByLabel('Senha', { exact: true }).fill('teste123')
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(page).toHaveURL(/\/catalogo$/)
    await expect(page.getByRole('heading', { name: TITULO['/catalogo'] })).toBeVisible()

    // Após sair, voltar no histórico não reabre a área logada.
    await sair(page)
    await page.goBack()
    await expect(page).toHaveURL(/\/login$/)
  } finally {
    await prisma.usuario.delete({ where: { id: cliente.id } })
  }
})

for (const role of ['CLIENTE', 'BARBEIRO', 'ADMIN'] as const) {
  test(`${role}: menu leva a todas as telas permitidas e bloqueia as demais`, async ({ page }) => {
    const usuario = await criarUsuario(role, randomUUID())
    const { links, proibidas } = PERFIS[role]
    try {
      await entrar(page, usuario.email, 'teste123')
      const ola = page.getByRole('heading', { name: `Olá, ${usuario.nome}!` })
      await expect(ola).toBeVisible()
      await semRolagemHorizontal(page, 'Painel')

      const header = page.getByRole('banner')
      for (const nome of TODOS_LINKS.filter(nome => !links.some(([l]) => l === nome))) {
        await expect.soft(header.getByRole('link', { name: nome, exact: true }), `${role} não deve ver o link "${nome}"`).toHaveCount(0)
      }

      for (const [nome, rota] of links) {
        const link = header.getByRole('link', { name: nome, exact: true })
        await expect.soft(link, `${role} deve ver o link "${nome}" no menu`).toBeVisible()
        if (!(await link.isVisible())) continue
        await link.click()
        await expect(page).toHaveURL(new RegExp(`${rota}$`))
        await expect.soft(page.getByRole('heading', { level: 1, name: TITULO[rota] }), `${rota} deve ter título h1`).toBeVisible()
        await semRolagemHorizontal(page, rota)
        // Logo do cabeçalho sempre volta ao painel.
        await header.getByRole('link', { name: /^Barber\s?Flow$/ }).click()
        await expect(ola).toBeVisible()
      }

      for (const rota of proibidas) {
        await page.goto(rota)
        await expect.soft(page, `${role} não deve acessar ${rota}`).toHaveURL(/\/$/)
      }

      // Recarregar a página preserva a sessão.
      await page.goto(links[0][1])
      await page.reload()
      await expect(page).toHaveURL(new RegExp(`${links[0][1]}$`))
      await sair(page)
    } finally {
      await prisma.usuario.delete({ where: { id: usuario.id } })
    }
  })
}

test('jornada completa: admin configura, cliente se cadastra e agenda, barbeiro atende e registra pagamento', async ({ page }) => {
  const suffix = randomUUID().slice(0, 8)
  const admin = await criarUsuario('ADMIN', randomUUID())
  const nomeServico = `Corte Jornada ${suffix}`
  const barbeiro = { nome: `Barbeiro Jornada ${suffix}`, email: `barbeiro-jornada-${suffix}@teste.local` }
  const cliente = { nome: `Cliente Jornada ${suffix}`, email: `cliente-jornada-${suffix}@teste.local` }
  const data = proximaSegunda()
  try {
    // 1. Admin cadastra serviço, barbeiro e jornada.
    await entrar(page, admin.email, 'teste123')
    const header = page.getByRole('banner')
    await header.getByRole('link', { name: 'Serviços', exact: true }).click()
    await page.getByLabel('Nome do serviço').fill(nomeServico)
    await page.getByLabel('Preço (R$)').fill('50')
    await page.getByLabel('Duração (min)').fill('30')
    await page.getByRole('button', { name: 'Salvar serviço' }).click()
    await expect(page.getByText(nomeServico)).toBeVisible()

    await header.getByRole('link', { name: 'Barbeiros', exact: true }).click()
    await page.getByRole('button', { name: 'Cadastrar barbeiro' }).click()
    await page.getByPlaceholder('Nome do barbeiro').fill(barbeiro.nome)
    await page.getByPlaceholder('email@silvabarbearia.com').fill(barbeiro.email)
    await page.getByPlaceholder('(31) 99999-9999').fill('(31) 98888-7777')
    await page.getByPlaceholder('Senha do barbeiro').fill('barb123')
    await page.getByRole('button', { name: 'Salvar', exact: true }).click()
    await expect(page.getByRole('cell', { name: barbeiro.nome })).toBeVisible()

    await header.getByRole('link', { name: 'Horários', exact: true }).click()
    await page.getByRole('combobox').first().selectOption({ label: barbeiro.nome })
    await page.getByRole('button', { name: 'Novo horário' }).click()
    const horas = page.locator('input[type="time"]')
    await horas.nth(0).fill('09:00')
    await horas.nth(1).fill('12:00')
    await page.getByRole('button', { name: 'Cadastrar horário' }).click()
    await expect(page.getByRole('cell', { name: '09:00' }).first()).toBeVisible()
    await sair(page)

    // 2. Cliente cria a conta e agenda pelo cartão do painel.
    await page.getByRole('link', { name: 'Registrar novo usuário' }).click()
    await expect(page.getByRole('button', { name: 'Cadastrar', exact: true })).toBeVisible()
    await page.getByLabel('Nome completo').fill(cliente.nome)
    await page.getByLabel('E-mail').fill(cliente.email)
    await page.getByLabel('Telefone').fill('(31) 97777-6666')
    await page.getByLabel('Senha').fill('cli123')
    await page.getByRole('button', { name: 'Cadastrar', exact: true }).click()
    await expect(page.getByRole('heading', { name: `Olá, ${cliente.nome}!` })).toBeVisible()
    await page.getByRole('main').getByRole('link', { name: /Agendamento/ }).click()
    await expect(page.getByRole('heading', { name: TITULO['/agendamento'] })).toBeVisible()
    await page.getByLabel('Serviço Desejado').selectOption({ label: `${nomeServico} · 30 min · R$ 50,00` })
    await page.getByLabel('Profissional / Barbeiro').selectOption({ label: barbeiro.nome })
    await page.getByLabel('Data do Agendamento').fill(data)
    await page.getByRole('button', { name: '09:00', exact: true }).click()
    await expect(page.getByRole('complementary', { name: 'Resumo do agendamento' })).toContainText('50,00')
    await page.getByRole('button', { name: 'Confirmar Agendamento', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Meus agendamentos', exact: true })).toBeVisible()
    await expect(page.getByText(nomeServico)).toBeVisible()
    await sair(page)

    // 3. Admin encontra o agendamento na consulta geral.
    await entrar(page, admin.email, 'teste123')
    await header.getByRole('link', { name: 'Consultar Agendamentos' }).click()
    await page.getByLabel('Cliente (Nome ou telefone)').fill(cliente.nome)
    await page.getByRole('button', { name: 'Consultar', exact: true }).click()
    await expect(page.getByRole('status').filter({ hasText: 'encontrado' })).toHaveText(/^1 agendamento encontrado/)
    await expect(page.getByRole('cell', { name: new RegExp(cliente.nome) })).toBeVisible()
    await sair(page)

    // 4. Barbeiro vê o atendimento na própria agenda.
    await entrar(page, barbeiro.email, 'barb123')
    await header.getByRole('link', { name: 'Minha Agenda' }).click()
    await page.getByLabel('Data').fill(data)
    await expect(page.getByRole('cell', { name: new RegExp(cliente.nome) })).toBeVisible()
    await expect(page.getByText('1 atendimento', { exact: true })).toBeVisible()

    // O atendimento acontece: deslocamos a reserva para o passado para liberar o pagamento.
    const ag = await prisma.agendamento.findFirstOrThrow({ where: { barbeiro: { email: barbeiro.email } } })
    const inicio = new Date(Date.now() - 2 * 60 * 60 * 1000)
    await prisma.agendamento.update({ where: { id: ag.id }, data: { dataHora: inicio, dataFim: new Date(inicio.getTime() + 30 * 60 * 1000) } })

    // 5. Barbeiro registra o pagamento e o vê no histórico.
    await header.getByRole('link', { name: 'Pagamentos' }).click()
    await page.getByLabel('Selecione o atendimento').selectOption({ index: 1 })
    await expect(page.getByText('R$ 50,00').first()).toBeVisible()
    await page.getByLabel('Forma de pagamento').selectOption('PIX')
    await page.getByRole('button', { name: 'Registrar pagamento' }).click()
    await expect(page.getByRole('status')).toBeVisible()
    await expect(page.getByText('Não há atendimentos concluídos aguardando pagamento.')).toBeVisible()
    await expect(page.getByRole('cell', { name: cliente.nome }).or(page.getByText(cliente.nome)).first()).toBeVisible()
    const pago = await prisma.pagamento.findUnique({ where: { agendamentoId: ag.id } })
    expect(pago?.formaPagamento).toBe('PIX')
    await sair(page)
  } finally {
    const usuarios = await prisma.usuario.findMany({ where: { email: { in: [admin.email, barbeiro.email, cliente.email] } } })
    const ids = usuarios.map(u => u.id)
    await prisma.pagamento.deleteMany({ where: { agendamento: { OR: [{ clienteId: { in: ids } }, { barbeiroId: { in: ids } }] } } })
    await prisma.agendamento.deleteMany({ where: { OR: [{ clienteId: { in: ids } }, { barbeiroId: { in: ids } }] } })
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } })
    await prisma.servico.deleteMany({ where: { nome: nomeServico } })
  }
})

test.afterAll(async () => { await prisma.$disconnect() })
