import { prisma } from './prisma'
import { enviarEmail } from './email'
import { FUSO } from './disponibilidade'

const dataHora = new Intl.DateTimeFormat('pt-BR', {
  timeZone: FUSO, weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
})
const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

async function carregar(agendamentoId: string) {
  return prisma.agendamento.findUnique({
    where: { id: agendamentoId },
    select: {
      dataHora: true, duracao: true, precoTotal: true, motivoCancelamento: true,
      cliente: { select: { nome: true, email: true } },
      barbeiro: { select: { nome: true } },
      servico: { select: { nome: true } },
    },
  })
}

// As notificações são disparadas depois que a operação já foi gravada e nunca
// derrubam a requisição: uma falha de SMTP apenas fica registrada no log.
const pendentes = new Set<Promise<void>>()

function disparar(tipo: string, envio: () => Promise<void>) {
  const promessa = envio()
    .catch(erro => console.error(`[email] falha ao enviar ${tipo}`, erro))
    .finally(() => pendentes.delete(promessa))
  pendentes.add(promessa)
}

/** Aguarda os envios em andamento (usado no encerramento da API e nos testes). */
export async function aguardarNotificacoes() {
  await Promise.all([...pendentes])
}

export function notificarAgendamentoCriado(agendamentoId: string) {
  disparar('confirmação de agendamento', async () => {
    const ag = await carregar(agendamentoId)
    if (!ag) return
    await enviarEmail(
      ag.cliente.email,
      'Agendamento realizado — Silva Barbearia',
      `Olá, ${ag.cliente.nome}!\n\n` +
        'Seu agendamento foi registrado:\n\n' +
        `Serviço: ${ag.servico.nome}\n` +
        `Profissional: ${ag.barbeiro.nome}\n` +
        `Data e horário: ${dataHora.format(ag.dataHora)}\n` +
        `Duração estimada: ${ag.duracao} min\n` +
        `Valor: ${moeda.format(Number(ag.precoTotal))}\n\n` +
        'Se precisar, você pode cancelar pelo sistema em "Meus agendamentos".',
    )
  })
}

export function notificarCancelamentoPelaBarbearia(agendamentoId: string) {
  disparar('aviso de cancelamento', async () => {
    const ag = await carregar(agendamentoId)
    if (!ag) return
    await enviarEmail(
      ag.cliente.email,
      'Agendamento cancelado — Silva Barbearia',
      `Olá, ${ag.cliente.nome}!\n\n` +
        `Seu agendamento de ${ag.servico.nome} com ${ag.barbeiro.nome} em ${dataHora.format(ag.dataHora)} foi cancelado pela barbearia.\n` +
        (ag.motivoCancelamento ? `\nMotivo: ${ag.motivoCancelamento}\n` : '') +
        '\nPedimos desculpas pelo transtorno. Você pode escolher um novo horário pelo sistema.',
    )
  })
}
