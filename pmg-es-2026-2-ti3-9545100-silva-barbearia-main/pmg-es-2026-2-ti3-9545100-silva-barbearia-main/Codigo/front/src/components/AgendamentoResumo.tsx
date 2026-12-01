import type { ReactNode } from 'react'
import type { Agendamento, StatusAgendamento } from '../lib/types'
import { dataHoraFormatada, moeda } from '../lib/agendamento'

const rotulos: Record<StatusAgendamento, string> = { PENDENTE: 'Pendente', CONFIRMADO: 'Confirmado', CONCLUIDO: 'Concluído', CANCELADO: 'Cancelado' }
const classeChip: Record<StatusAgendamento, string> = { PENDENTE: 'chip--pendente', CONFIRMADO: 'chip--confirmado', CONCLUIDO: 'chip--concluido', CANCELADO: 'chip--cancelado' }
export function StatusBadge({ status }: { status: StatusAgendamento }) {
  return <span className={`chip ${classeChip[status]}`}>{rotulos[status]}</span>
}

export function AgendamentoResumo({ agendamento, statusExibido }: { agendamento: Agendamento; statusExibido?: ReactNode }) {
  const linhas = [
    ['Serviço', agendamento.servico.nome], ['Profissional', agendamento.barbeiro.nome],
    ['Data / Horário', dataHoraFormatada(agendamento.dataHora)],
    ['Duração Estimada', `${agendamento.duracao} min`], ['Valor Total', moeda(agendamento.precoTotal)],
  ]
  return <div className="space-y-4">
    <dl className="space-y-3">
      {linhas.map(([label, valor]) => <div key={label} className="flex flex-wrap justify-between gap-x-6 gap-y-1 border-b border-slate-100 pb-3">
        <dt className="text-sm text-slate-500">{label}</dt><dd className="break-words font-medium">{valor}</dd>
      </div>)}
      <div className="flex items-center justify-between gap-4"><dt className="text-sm text-slate-500">Status</dt><dd>{statusExibido ?? <StatusBadge status={agendamento.status} />}</dd></div>
    </dl>
    {agendamento.motivoCancelamento && <div className="rounded-lg bg-slate-50 p-3">
      <p className="text-sm font-medium">Motivo do cancelamento</p>
      <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-600">{agendamento.motivoCancelamento}</p>
    </div>}
  </div>
}
