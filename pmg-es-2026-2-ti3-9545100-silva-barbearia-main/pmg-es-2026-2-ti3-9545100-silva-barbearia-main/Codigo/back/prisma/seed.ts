import { PrismaClient, type Role } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

const SENHA_PADRAO = '123456'

const USUARIOS: { nome: string; email: string; role: Role; telefone: string }[] = [
  { nome: 'Administrador Silva', email: 'admin@silvabarbearia.com', role: 'ADMIN', telefone: '(31) 99999-0000' },
  { nome: 'Vitor', email: 'vitor@silvabarbearia.com', role: 'BARBEIRO', telefone: '(31) 98888-0000' },
  { nome: 'João Cliente', email: 'cliente@exemplo.com', role: 'CLIENTE', telefone: '(31) 97777-0000' },
]

async function main() {
  const senhaHash = await bcrypt.hash(SENHA_PADRAO, 10)

  for (const u of USUARIOS) {
    await prisma.usuario.upsert({
      where: { email: u.email },
      update: {},
      create: { ...u, senhaHash },
    })
  }

  // Seed de serviços
  const SERVICOS = [
    { nome: 'Corte Clássico', preco: 45.0, duracao: 30, descricao: 'Corte tradicional com máquina e tesoura' },
    { nome: 'Barba Completa', preco: 30.0, duracao: 20, descricao: 'Aparar e modelar barba com navalha' },
    { nome: 'Combo Corte + Barba', preco: 65.0, duracao: 50, descricao: 'Combo completo de corte e barba' },
    { nome: 'Sobrancelha', preco: 15.0, duracao: 10, descricao: 'Design e acabamento de sobrancelha' },
    { nome: 'Corte Infantil', preco: 35.0, duracao: 25, descricao: 'Corte especial para crianças até 12 anos' },
    { nome: 'Acabamento', preco: 20.0, duracao: 15, descricao: 'Acabamento com navalha e máquina' },
  ]

  for (const s of SERVICOS) {
    const existe = await prisma.servico.findFirst({ where: { nome: s.nome } })
    if (!existe) {
      await prisma.servico.create({ data: s })
    }
  }

  console.log('Seed concluído. Usuários (senha para todos: %s):', SENHA_PADRAO)
  for (const u of USUARIOS) console.log(`  ${u.role.padEnd(8)} ${u.email}`)
  console.log('Serviços cadastrados:', SERVICOS.map((s) => s.nome).join(', '))
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
