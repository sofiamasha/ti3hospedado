import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { PrismaClient } from '../../back/node_modules/@prisma/client/default.js'
import bcrypt from '../../back/node_modules/bcryptjs/index.js'

const prisma = new PrismaClient({ datasourceUrl: process.env.TEST_DATABASE_URL })

async function entrar(page: import('@playwright/test').Page, email: string, senha: string) {
  await page.goto('/login')
  await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible()
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Senha', { exact: true }).fill(senha)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
}

test('usuário altera a senha pela tela de login e entra com a nova', async ({ page }) => {
  const email = `senha-${randomUUID()}@teste.local`
  const usuario = await prisma.usuario.create({ data: { nome: 'Senha E2E', email, senhaHash: await bcrypt.hash('antiga1', 4) } })
  try {
    await page.goto('/login')
    await page.getByRole('link', { name: 'Alterar senha' }).click()
    await expect(page).toHaveURL(/\/alterar-senha$/)
    // A URL muda antes da tela: espera o formulário novo para não preencher o e-mail do login.
    await expect(page.getByRole('button', { name: 'Enviar código' })).toBeVisible()
    await page.getByLabel('E-mail').fill(email)
    await page.getByRole('button', { name: 'Enviar código' }).click()
    await expect(page.getByLabel('Código de verificação')).toBeVisible()
    // O código real só chega por e-mail; fixamos um conhecido para o teste.
    await prisma.codigoRedefinicaoSenha.update({ where: { usuarioId: usuario.id }, data: { codigoHash: await bcrypt.hash('123456', 4) } })
    await page.getByLabel('Código de verificação').fill('000000')
    await page.getByLabel('Nova senha', { exact: true }).fill('nova123')
    await page.getByLabel('Confirmar nova senha').fill('nova123')
    await page.getByRole('button', { name: 'Alterar senha' }).click()
    await expect(page.getByText('Código inválido ou expirado')).toBeVisible()
    await page.getByLabel('Código de verificação').fill('123456')
    await page.getByLabel('Confirmar nova senha').fill('outra99')
    await page.getByRole('button', { name: 'Alterar senha' }).click()
    await expect(page.getByText('A confirmação não confere com a nova senha.')).toBeVisible()
    await page.getByLabel('Confirmar nova senha').fill('nova123')
    await page.getByRole('button', { name: 'Alterar senha' }).click()
    await expect(page.getByRole('status')).toContainText('Senha alterada com sucesso')
    await page.getByRole('button', { name: 'Voltar para o login' }).click()
    await entrar(page, email, 'nova123')
    await expect(page).not.toHaveURL(/\/login/)
  } finally {
    await prisma.usuario.delete({ where: { id: usuario.id } })
  }
})

test('admin cadastra horário com almoço e os horários do almoço somem da consulta', async ({ page }) => {
  const suffix = randomUUID()
  const admin = await prisma.usuario.create({ data: { nome: 'Admin E2E', email: `admin-${suffix}@teste.local`, senhaHash: await bcrypt.hash('teste123', 4), role: 'ADMIN' } })
  const barbeiro = await prisma.usuario.create({ data: { nome: `Barbeiro ${suffix.slice(0, 8)}`, email: `barbeiro-${suffix}@teste.local`, senhaHash: 'unused', role: 'BARBEIRO' } })
  const servico = await prisma.servico.create({ data: { nome: `Corte ${suffix.slice(0, 8)}`, preco: 45, duracao: 30 } })
  const day = new Date()
  day.setUTCDate(day.getUTCDate() + ((8 - day.getUTCDay()) % 7 || 7))
  const data = day.toISOString().slice(0, 10)
  try {
    await entrar(page, admin.email, 'teste123')
    await expect(page).not.toHaveURL(/\/login/)
    await page.goto('/horarios')
    await page.locator('select').first().selectOption(barbeiro.id)
    await page.getByRole('button', { name: 'Novo horário' }).click()
    const horas = page.locator('input[type="time"]')
    await horas.nth(0).fill('09:00')
    await horas.nth(1).fill('11:00')
    await horas.nth(2).fill('10:00')
    await horas.nth(3).fill('10:30')
    await page.getByRole('button', { name: 'Cadastrar horário' }).click()
    await expect(page.getByRole('cell', { name: '10:00 – 10:30' })).toBeVisible()

    await page.goto('/horarios-disponiveis')
    await page.getByLabel('Barbeiro').selectOption(barbeiro.id)
    await page.getByLabel('Data').fill(data)
    // A grade é de 30 em 30 min: 10:00 cai no almoço (10:00–10:30) e não aparece.
    await expect(page.getByText('09:30', { exact: true })).toBeVisible()
    await expect(page.getByText('10:30', { exact: true })).toBeVisible()
    await expect(page.getByText('10:00', { exact: true })).toHaveCount(0)
  } finally {
    await prisma.horario.deleteMany({ where: { barbeiroId: barbeiro.id } })
    await prisma.usuario.deleteMany({ where: { id: { in: [admin.id, barbeiro.id] } } })
    await prisma.servico.delete({ where: { id: servico.id } })
  }
})
