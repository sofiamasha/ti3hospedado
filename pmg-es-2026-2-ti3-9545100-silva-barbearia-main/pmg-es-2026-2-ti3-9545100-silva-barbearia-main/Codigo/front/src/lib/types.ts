export type Role = 'CLIENTE' | 'ADMIN' | 'BARBEIRO'

export interface Usuario {
  sub: string
  role: Role
  nome: string
}

export interface Servico {
  id: string
  nome: string
  preco: number
  duracao: number
  descricao: string | null
  ativo: boolean
}

export type DiaSemana = 'DOMINGO' | 'SEGUNDA' | 'TERCA' | 'QUARTA' | 'QUINTA' | 'SEXTA' | 'SABADO'
export interface BarbeiroAgendamento {
  id: string
  nome: string
  diasAtendimento: DiaSemana[]
}

export type StatusAgendamento = 'PENDENTE' | 'CONFIRMADO' | 'CONCLUIDO' | 'CANCELADO'
export interface Agendamento {
  id: string
  clienteId: string
  barbeiroId: string
  servicoId: string
  servico: { id: string; nome: string }
  barbeiro: { id: string; nome: string }
  dataHora: string
  dataFim: string
  duracao: number
  precoTotal: number
  status: StatusAgendamento
  motivoCancelamento: string | null
}

export interface Disponibilidade {
  data: string
  horarios: Array<{ hora: string; dataHora: string }>
}

export interface Horario {
  id: string
  barbeiroId: string
  diaSemana: DiaSemana
  horaInicio: string
  horaFim: string
  almocoInicio: string | null
  almocoFim: string | null
  barbeiro: {
    id: string
    nome: string
  }
}

export interface Perfil {
  id: string
  nome: string
  email: string
  telefone: string | null
  role: Role
}

export interface ClienteResumo {
  id: string
  nome: string
  telefone: string | null
}

export interface AgendamentoConsulta extends Agendamento {
  cliente: ClienteResumo
  observacoes: string | null
  createdAt: string
  updatedAt: string
}

export interface AgendamentoDetalhes extends AgendamentoConsulta {
  cliente: ClienteResumo & { email: string }
  barbeiro: { id: string; nome: string; telefone: string | null; email: string }
  servico: { id: string; nome: string; descricao: string | null; ativo: boolean }
  pagamento: {
    id: string
    valor: number
    formaPagamento: 'PIX' | 'DINHEIRO' | 'CARTAO_CREDITO' | 'CARTAO_DEBITO'
    dataPagamento: string
    registradoPor: { id: string; nome: string }
  } | null
}
