import { test, expect } from '@playwright/test'

const clienteId = '11111111-1111-4111-8111-111111111111'
const barbeiroId = '22222222-2222-4222-8222-222222222222'
const servicoId = '33333333-3333-4333-8333-333333333333'
const dataHora = '2099-01-05T12:00:00.000Z'

test('barbeiro pesquisa cliente, revisa o resumo e agenda um horario livre', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('barberflow.token', 'token-e2e'))
  await page.route('**/api/**', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

    if (url.pathname.endsWith('/auth/me')) return json({ sub: barbeiroId, role: 'BARBEIRO', nome: 'Rafael Martins' })
    if (url.pathname.endsWith('/servicos')) return json([{ id: servicoId, nome: 'Corte Masculino + Barba', preco: 60, duracao: 60, descricao: null, ativo: true }])
    if (url.pathname.endsWith('/barbeiros/agendamento')) return json([{ id: barbeiroId, nome: 'Rafael Martins', diasAtendimento: ['SEGUNDA'] }])
    if (url.pathname.endsWith('/clientes')) return json([{ id: clienteId, nome: 'Lucas Mendes', telefone: '(31) 98877-6655' }])
    if (url.pathname.endsWith('/barbeiros/disponibilidade')) return json({ data: '2099-01-05', horarios: [{ hora: '09:00', dataHora }] })
    if (url.pathname.endsWith('/agendamentos/interno') && request.method() === 'POST') {
      expect(request.postDataJSON()).toMatchObject({
        clienteId,
        barbeiroId,
        servicoId,
        dataHora,
        observacoes: 'Agendado presencialmente na recepcao',
      })
      return json({ id: '44444444-4444-4444-8444-444444444444' }, 201)
    }
    if (url.pathname.endsWith('/minha-agenda')) return json([])
    return json({ message: `Mock ausente: ${url.pathname}` }, 404)
  })

  await page.goto('/agendar-cliente')
  await expect(page.getByRole('heading', { name: 'Agendar Horário para Cliente' })).toBeVisible()
  await expect(page.getByLabel('Barbeiro')).toHaveValue(barbeiroId)

  await page.getByLabel('Buscar cliente por telefone ou nome').fill('Lucas')
  await page.getByRole('option', { name: /Lucas Mendes/ }).click()
  await page.getByLabel('Serviço').selectOption(servicoId)
  await page.getByLabel('Data').fill('2099-01-05')
  await page.getByRole('button', { name: '09:00', exact: true }).click()
  await page.getByLabel('Observações (Opcional)').fill('Agendado presencialmente na recepcao')

  const resumo = page.getByRole('complementary', { name: 'Resumo do agendamento' })
  await expect(resumo).toContainText('Lucas Mendes')
  await expect(resumo).toContainText('(31) 98877-6655')
  await expect(resumo).toContainText('Corte Masculino + Barba')
  await expect(resumo).toContainText('Rafael Martins')
  await expect(resumo).toContainText('R$ 60,00')

  for (const width of [375, 414, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    if (width === 375) await page.screenshot({ path: 'test-results/agendar-cliente-mobile.png', fullPage: true })
  }

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.screenshot({ path: 'test-results/agendar-cliente-preenchido.png', fullPage: true })
  await page.getByRole('button', { name: 'Confirmar Agendamento' }).click()
  await expect(page).toHaveURL(/\/minha-agenda\?data=2099-01-05$/)
  await expect(page.getByRole('heading', { name: 'Minha Agenda' })).toBeVisible()
})
