import { randomInt } from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import { conferirSenha, gerarToken, hashSenha } from '../lib/auth'
import { enviarEmail } from '../lib/email'
import { requireAuth } from '../middleware/auth'
import { limiteCodigoPorIp, limiteLoginPorEmail, limiteLoginPorIp } from '../lib/limiteTentativas'

export const authRouter = Router()

const registerSchema = z.object({
  nome: z.string().min(1),
  email: z.string().email(),
  senha: z.string().min(6),
  telefone: z.string().min(1),
})

const loginSchema = z.object({
  email: z.string().email(),
  senha: z.string().min(1),
})

const solicitarCodigoSchema = z.object({
  email: z.string().email(),
})

const alterarSenhaSchema = z.object({
  email: z.string().email(),
  codigo: z.string().regex(/^\d{6}$/, 'O código deve ter 6 dígitos'),
  novaSenha: z.string().min(6, 'A nova senha deve ter ao menos 6 caracteres'),
})

const CODIGO_VALIDADE_MS = 15 * 60_000
const REENVIO_MINIMO_MS = 60_000
const MAX_TENTATIVAS = 5

// Cadastro público — cria sempre um usuário com perfil CLIENTE.
authRouter.post('/register', async (req, res) => {
  const dados = registerSchema.parse(req.body)

  const jaExiste = await prisma.usuario.findUnique({ where: { email: dados.email } })
  if (jaExiste) {
    res.status(409).json({ message: 'Já existe uma conta com esse e-mail' })
    return
  }

  const usuario = await prisma.usuario.create({
    data: {
      nome: dados.nome,
      email: dados.email,
      telefone: dados.telefone,
      senhaHash: await hashSenha(dados.senha),
      role: 'CLIENTE',
    },
  })

  const payload = { sub: usuario.id, role: usuario.role, nome: usuario.nome }
  res.status(201).json({ token: gerarToken(payload), usuario: payload })
})

authRouter.post('/login', async (req, res) => {
  const { email, senha } = loginSchema.parse(req.body)
  const chaveEmail = email.trim().toLowerCase()
  const chaveIp = req.ip ?? 'desconhecido'

  const espera = Math.max(limiteLoginPorEmail.bloqueio(chaveEmail), limiteLoginPorIp.bloqueio(chaveIp))
  if (espera > 0) {
    res.set('Retry-After', String(espera))
    res.status(429).json({ message: `Muitas tentativas de login. Tente novamente em ${Math.ceil(espera / 60)} minuto(s).` })
    return
  }

  const usuario = await prisma.usuario.findUnique({ where: { email } })
  if (!usuario || !(await conferirSenha(senha, usuario.senhaHash))) {
    limiteLoginPorEmail.registrarFalha(chaveEmail)
    limiteLoginPorIp.registrarFalha(chaveIp)
    res.status(401).json({ message: 'E-mail ou senha inválidos' })
    return
  }

  limiteLoginPorEmail.limpar(chaveEmail)

  const payload = { sub: usuario.id, role: usuario.role, nome: usuario.nome }
  res.json({ token: gerarToken(payload), usuario: payload })
})

// Etapa 1 da alteração de senha: envia um código de verificação para o e-mail.
// Responde 204 mesmo quando o e-mail não existe, para não revelar quais contas estão cadastradas.
authRouter.post('/alterar-senha/codigo', async (req, res) => {
  const { email } = solicitarCodigoSchema.parse(req.body)
  const chaveIp = req.ip ?? 'desconhecido'
  const espera = limiteCodigoPorIp.bloqueio(chaveIp)
  if (espera > 0) {
    res.set('Retry-After', String(espera))
    res.status(429).json({ message: `Muitos pedidos de código. Tente novamente em ${Math.ceil(espera / 60)} minuto(s).` })
    return
  }
  limiteCodigoPorIp.registrarFalha(chaveIp)

  const usuario = await prisma.usuario.findUnique({
    where: { email },
    include: { codigoRedefinicao: true },
  })
  const enviadoEm = usuario?.codigoRedefinicao?.enviadoEm
  const emEspera = enviadoEm && Date.now() - enviadoEm.getTime() < REENVIO_MINIMO_MS

  if (usuario && !emEspera) {
    const codigo = randomInt(0, 1_000_000).toString().padStart(6, '0')
    const dados = {
      codigoHash: await hashSenha(codigo),
      expiraEm: new Date(Date.now() + CODIGO_VALIDADE_MS),
      tentativas: 0,
      enviadoEm: new Date(),
    }
    await prisma.codigoRedefinicaoSenha.upsert({
      where: { usuarioId: usuario.id },
      create: { usuarioId: usuario.id, ...dados },
      update: dados,
    })

    // Não aguarda o envio para que o tempo de resposta não denuncie se a conta existe.
    enviarEmail(
      usuario.email,
      'Código para alterar sua senha — BarberFlow',
      `Olá, ${usuario.nome}!\n\nSeu código para alterar a senha é: ${codigo}\n\n` +
        `Ele expira em ${CODIGO_VALIDADE_MS / 60_000} minutos. Se você não pediu a alteração, ignore este e-mail.`,
    ).catch((err) => console.error('[email] falha ao enviar código de alteração de senha', err))
  }

  res.status(204).end()
})

// Etapa 2: confere o código recebido por e-mail e grava a nova senha.
authRouter.post('/alterar-senha', async (req, res) => {
  const { email, codigo, novaSenha } = alterarSenhaSchema.parse(req.body)

  const usuario = await prisma.usuario.findUnique({
    where: { email },
    include: { codigoRedefinicao: true },
  })
  const registro = usuario?.codigoRedefinicao
  // Conta a tentativa antes de conferir, de forma atômica, para que requisições paralelas não furem o limite.
  const tentativa = registro
    ? await prisma.codigoRedefinicaoSenha.updateMany({
        where: { id: registro.id, tentativas: { lt: MAX_TENTATIVAS }, expiraEm: { gt: new Date() } },
        data: { tentativas: { increment: 1 } },
      })
    : { count: 0 }

  if (!usuario || !registro || tentativa.count === 0 || !(await conferirSenha(codigo, registro.codigoHash))) {
    res.status(400).json({ message: 'Código inválido ou expirado. Solicite um novo código.' })
    return
  }

  await prisma.$transaction([
    prisma.usuario.update({ where: { id: usuario.id }, data: { senhaHash: await hashSenha(novaSenha) } }),
    prisma.codigoRedefinicaoSenha.delete({ where: { id: registro.id } }),
  ])

  res.status(204).end()
})

authRouter.get('/me', requireAuth, (req, res) => {
  res.json(req.usuario)
})
