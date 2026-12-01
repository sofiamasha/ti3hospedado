import nodemailer from 'nodemailer'
import { env } from '../env'

const transporter = env.smtp.host
  ? nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.port === 465,
      auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
    })
  : null

export async function enviarEmail(para: string, assunto: string, texto: string): Promise<void> {
  if (!transporter) {
    console.log(`[email] SMTP não configurado — para: ${para} | assunto: ${assunto}\n${texto}`)
    return
  }
  await transporter.sendMail({ from: env.smtp.from, to: para, subject: assunto, text: texto })
}
