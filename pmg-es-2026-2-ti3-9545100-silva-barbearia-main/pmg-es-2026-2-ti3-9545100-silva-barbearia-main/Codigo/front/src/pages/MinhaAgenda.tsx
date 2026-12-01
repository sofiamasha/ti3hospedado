import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { Link } from 'react-router-dom'
import { Alert, Button, Field, Input, Kpi, PageHeader } from '../components/ui'
import { Icon } from '../components/Icon'
import { Modal } from '../components/Modal'
import { StatusBadge } from '../components/AgendamentoResumo'
import { api } from '../lib/api'
import { FUSO, hojeLocal, mensagemErro } from '../lib/agendamento'
import type { BarbeiroAgendamento, StatusAgendamento } from '../lib/types'

interface Atendimento {
  id: string
  dataHora: string
  dataFim: string
  duracao: number
  status: StatusAgendamento
  observacoes: string | null
  cliente: { nome: string; telefone: string | null }
  servico: { nome: string }
}

type Acao = 'confirmar' | 'concluir'

// Mesmas regras de transição validadas pelo back-end (rotas /minha-agenda/:id/...).
function acoesDisponiveis(item: Atendimento, agora: number) {
  const ativo = item.status === 'PENDENTE' || item.status === 'CONFIRMADO'
  return {
    confirmar: item.status === 'PENDENTE' && new Date(item.dataFim).getTime() > agora,
    concluir: ativo && new Date(item.dataHora).getTime() <= agora,
    cancelar: ativo,
  }
}

const formatarHorario = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' })
const formatarDiaExtenso = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

function deslocarData(data: string, dias: number) {
  const nova = new Date(`${data}T12:00:00Z`)
  nova.setUTCDate(nova.getUTCDate() + dias)
  return nova.toISOString().slice(0, 10)
}

function dataValida(valor: string | null) {
  return valor && /^\d{4}-\d{2}-\d{2}$/.test(valor) ? valor : hojeLocal()
}

export function MinhaAgenda() {
  const { usuario } = useAuth()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const [data, setData] = useState(() => dataValida(params.get('data')))
  const [barbeiroId, setBarbeiroId] = useState(() => usuario?.role === 'BARBEIRO' ? usuario.sub : (params.get('barbeiroId') || ''))
  const [barbeiros, setBarbeiros] = useState<BarbeiroAgendamento[]>([])
  const [lista, setLista] = useState<Atendimento[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [recarregar, setRecarregar] = useState(0)
  const mensagem = (location.state as { mensagem?: string } | null)?.mensagem
  const [aviso, setAviso] = useState('')
  const [erroAcao, setErroAcao] = useState('')
  const [alterandoId, setAlterandoId] = useState('')
  const [cancelando, setCancelando] = useState<Atendimento | null>(null)
  const [motivo, setMotivo] = useState('')
  const [erroModal, setErroModal] = useState('')
  const envioEmCurso = useRef(false)
  const botaoOrigem = useRef<HTMLButtonElement | null>(null)

  function substituir(atualizado: Atendimento) {
    setLista(atual => atual.map(item => item.id === atualizado.id ? atualizado : item))
  }

  async function executar(item: Atendimento, acao: Acao) {
    if (envioEmCurso.current) return
    envioEmCurso.current = true
    setAlterandoId(item.id)
    setErroAcao('')
    setAviso('')
    try {
      substituir(await api<Atendimento>(`/minha-agenda/${item.id}/${acao}`, { method: 'PUT' }))
      setAviso(acao === 'confirmar'
        ? `Atendimento de ${item.cliente.nome} confirmado.`
        : `Atendimento de ${item.cliente.nome} concluído.`)
    } catch (error) {
      setErroAcao(mensagemErro(error))
      setRecarregar(atual => atual + 1)
    } finally {
      envioEmCurso.current = false
      setAlterandoId('')
    }
  }

  function abrirCancelamento(item: Atendimento, botao: HTMLButtonElement) {
    botaoOrigem.current = botao
    setCancelando(item)
    setMotivo('')
    setErroModal('')
    setErroAcao('')
    setAviso('')
  }

  async function confirmarCancelamento(event: FormEvent) {
    event.preventDefault()
    if (!cancelando || envioEmCurso.current) return
    envioEmCurso.current = true
    setAlterandoId(cancelando.id)
    setErroModal('')
    try {
      substituir(await api<Atendimento>(`/minha-agenda/${cancelando.id}/cancelar`, {
        method: 'PUT', body: { motivoCancelamento: motivo.trim() || undefined },
      }))
      setAviso(`Atendimento de ${cancelando.cliente.nome} cancelado. O horário foi liberado.`)
      setCancelando(null)
    } catch (error) {
      setErroModal(mensagemErro(error))
    } finally {
      envioEmCurso.current = false
      setAlterandoId('')
    }
  }

  useEffect(() => {
    if (usuario?.role !== 'ADMIN') return
    const controller = new AbortController()
    api<BarbeiroAgendamento[]>('/barbeiros/agendamento', { signal: controller.signal })
      .then(resultado => { if (!controller.signal.aborted) setBarbeiros(resultado) })
      .catch(error => { if (!controller.signal.aborted) setErro(mensagemErro(error)) })
    return () => controller.abort()
  }, [usuario?.role])

  useEffect(() => {
    const controller = new AbortController()
    setErro('')
    setLista([])
    if (!barbeiroId) {
      setCarregando(false)
      return () => controller.abort()
    }
    setCarregando(true)
    const query = new URLSearchParams({ data, barbeiroId })
    api<Atendimento[]>(`/minha-agenda?${query}`, { signal: controller.signal })
      .then(resultado => { if (!controller.signal.aborted) setLista(resultado) })
      .catch(error => { if (!controller.signal.aborted) setErro(mensagemErro(error)) })
      .finally(() => { if (!controller.signal.aborted) setCarregando(false) })
    return () => controller.abort()
  }, [barbeiroId, data, recarregar])

  function atualizarUrl(novaData: string, novoBarbeiroId: string) {
    const query = new URLSearchParams({ data: novaData })
    if (novoBarbeiroId) query.set('barbeiroId', novoBarbeiroId)
    setParams(query, { replace: true })
  }

  function selecionarData(nova: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nova) || nova < '0001-01-01' || nova > '9999-12-31') return
    const date = new Date(`${nova}T12:00:00Z`)
    if (!Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === nova) {
      setData(nova)
      setRecarregar(atual => atual + 1)
      atualizarUrl(nova, barbeiroId)
    }
  }

  function selecionarBarbeiro(id: string) {
    setBarbeiroId(id)
    atualizarUrl(data, id)
  }

  const minutos = lista.reduce((total, item) => total + item.duracao, 0)
  const tempoServico = `${Math.floor(minutos / 60)}h${String(minutos % 60).padStart(2, '0')}min`
  const confirmados = lista.filter(item => item.status === 'CONFIRMADO').length
  const concluidos = lista.filter(item => item.status === 'CONCLUIDO').length
  const cancelados = lista.filter(item => item.status === 'CANCELADO').length
  // Apenas exibição: primeiro atendimento ainda não iniciado e não cancelado da lista carregada.
  const proximo = lista.find(item => (item.status === 'PENDENTE' || item.status === 'CONFIRMADO') && new Date(item.dataHora).getTime() >= Date.now())

  return <div className="space-y-6">
    <PageHeader
      subtitulo={formatarDiaExtenso.format(new Date(`${data}T12:00:00Z`))}
      titulo="Minha Agenda"
      descricao="Visualize os atendimentos agendados por profissional e data."
      acoes={<Link to="/agendar-cliente" className="btn btn--primario"><Icon nome="calendarioMais" />Novo agendamento</Link>}
    />
    {mensagem && <p role="status" className="notice">{mensagem}</p>}
    {aviso && <p role="status" className="notice">{aviso}</p>}
    {erroAcao && <Alert><p>{erroAcao}</p></Alert>}

    <div className="card flex flex-wrap items-end gap-3">
      {usuario?.role === 'ADMIN' && <div className="w-full sm:w-auto"><Field label="Barbeiro">
        <select className="appointment-control sm:min-w-56" value={barbeiroId} onChange={event => selecionarBarbeiro(event.target.value)}>
          <option value="">Selecione um barbeiro</option>
          {barbeiros.map(item => <option key={item.id} value={item.id}>{item.nome}</option>)}
        </select>
      </Field></div>}
      <div className="min-w-0 flex-1 sm:flex-none"><Field label="Data">
        <Input type="date" value={data} min="0001-01-01" max="9999-12-31" required onChange={event => selecionarData(event.target.value)} />
      </Field></div>
      <div className="segmented" role="group" aria-label="Navegar entre dias">
        <Button variante="secundario" className="btn--icone" aria-label="Dia anterior" title="Dia anterior" disabled={data === '0001-01-01'} onClick={() => selecionarData(deslocarData(data, -1))}><Icon nome="esquerda" /></Button>
        <Button variante="secundario" onClick={() => selecionarData(hojeLocal())}>Hoje</Button>
        <Button variante="secundario" className="btn--icone" aria-label="Próximo dia" title="Próximo dia" disabled={data === '9999-12-31'} onClick={() => selecionarData(deslocarData(data, 1))}><Icon nome="direita" /></Button>
      </div>
    </div>

    {barbeiroId && !carregando && !erro && <dl className="kpi-grid">
      <Kpi icone="calendario" rotulo="Agendados no dia" valor={lista.length} />
      <Kpi icone="confirmado" rotulo="Confirmados" valor={confirmados} />
      <Kpi icone="tesoura" rotulo="Concluídos" valor={concluidos} />
      <Kpi icone="cancelado" rotulo="Cancelados" valor={cancelados} />
    </dl>}

    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
      <section aria-labelledby="titulo-atendimentos" className="min-w-0">
        <h2 id="titulo-atendimentos" className="section-title mb-3">Atendimentos do dia</h2>
        {!barbeiroId ? <p className="empty-state">Selecione um barbeiro para consultar a agenda.</p>
          : carregando ? <p role="status" className="empty-state">Carregando agenda…</p>
          : erro ? <Alert><p>{erro}</p><Button variante="secundario" className="mt-3" onClick={() => setRecarregar(atual => atual + 1)}>Tentar novamente</Button></Alert>
          : <>
            {lista.length === 0 ? <p className="empty-state">Nenhum atendimento agendado para esta data.</p>
              : <div className="table-scroll">
                <table className="agenda-table">
                  <caption className="sr-only">Atendimentos de {data.split('-').reverse().join('/')}</caption>
                  <thead><tr>
                    {['Horário', 'Cliente', 'Serviço', 'Duração', 'Status', 'Ações'].map(titulo => <th key={titulo} scope="col">{titulo}</th>)}
                  </tr></thead>
                  <tbody>{lista.map(item => <tr key={item.id} data-status={item.status}>
                    <td className="whitespace-nowrap"><span className="agenda-hora">{formatarHorario.format(new Date(item.dataHora))}</span></td>
                    <td><span className="block font-semibold">{item.cliente.nome}</span>{item.cliente.telefone && <span className="whitespace-nowrap text-[13px] text-texto-suave">{item.cliente.telefone}</span>}</td>
                    <td className="break-words">{item.servico.nome}</td>
                    <td className="whitespace-nowrap text-texto-suave">{item.duracao} min</td>
                    <td>{item.status === 'PENDENTE'
                      ? <span className="chip chip--pendente">Agendado</span>
                      : <StatusBadge status={item.status} />}</td>
                    <td><AcoesAtendimento item={item} ocupado={!!alterandoId}
                      onAcao={acao => void executar(item, acao)}
                      onCancelar={botao => abrirCancelamento(item, botao)} /></td>
                  </tr>)}</tbody>
                </table>
              </div>}
            <div aria-live="polite" className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
              <p className="font-semibold">{lista.length} {lista.length === 1 ? 'atendimento' : 'atendimentos'}</p>
              <p className="text-texto-suave"><span className="font-semibold text-texto">{tempoServico}</span> de serviços</p>
            </div>
          </>}
      </section>

      {barbeiroId && !carregando && !erro && <aside aria-labelledby="titulo-proximo" className="card card--escuro order-first h-fit xl:order-none">
        <h2 id="titulo-proximo" className="kpi__rotulo !text-[#A39A8E]"><Icon nome="relogio" tamanho={16} />Próximo cliente</h2>
        {proximo ? <div className="mt-4">
          <p className="font-display text-4xl font-medium tracking-wide text-latao">{formatarHorario.format(new Date(proximo.dataHora))}</p>
          <p className="mt-3 text-base font-semibold text-white">{proximo.cliente.nome}</p>
          <p className="mt-1 text-sm text-[#CFC6B8]">{proximo.servico.nome} · {proximo.duracao} min</p>
          {proximo.cliente.telefone && <p className="mt-4 border-t border-grafite-2 pt-4 text-sm text-[#CFC6B8]">{proximo.cliente.telefone}</p>}
          {proximo.observacoes && <p className="mt-2 text-sm text-[#CFC6B8]">{proximo.observacoes}</p>}
        </div> : <p className="mt-4 text-sm text-[#CFC6B8]">Nenhum atendimento a seguir nesta data.</p>}
      </aside>}
    </div>

    {cancelando && <Modal titulo="Cancelar atendimento" ocupado={!!alterandoId} returnFocus={botaoOrigem.current} onClose={() => setCancelando(null)}>
      <form className="space-y-5" onSubmit={event => void confirmarCancelamento(event)}>
        <p className="text-sm">
          {cancelando.cliente.nome} · {cancelando.servico.nome} às {formatarHorario.format(new Date(cancelando.dataHora))}.
          O horário volta a ficar disponível para novas reservas.
        </p>
        <Field label="Motivo do cancelamento (opcional)">
          <textarea className="appointment-control" rows={3} maxLength={1000} value={motivo} disabled={!!alterandoId}
            onChange={event => setMotivo(event.target.value)} placeholder="Ex.: cliente não compareceu, imprevisto do profissional…" />
        </Field>
        {erroModal && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-600">{erroModal}</p>}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button type="button" variante="secundario" disabled={!!alterandoId} onClick={() => setCancelando(null)} autoFocus>Voltar</Button>
          <Button type="submit" variante="destrutivo" disabled={!!alterandoId}>{alterandoId ? 'Cancelando…' : 'Confirmar cancelamento'}</Button>
        </div>
      </form>
    </Modal>}
  </div>
}

function AcoesAtendimento({ item, ocupado, onAcao, onCancelar }: {
  item: Atendimento
  ocupado: boolean
  onAcao: (acao: Acao) => void
  onCancelar: (botao: HTMLButtonElement) => void
}) {
  const acoes = acoesDisponiveis(item, Date.now())
  if (!acoes.confirmar && !acoes.concluir && !acoes.cancelar) return <span className="text-texto-suave">—</span>
  return <div className="flex flex-wrap gap-2">
    {acoes.confirmar && <Button variante="secundario" disabled={ocupado} onClick={() => onAcao('confirmar')}>Confirmar</Button>}
    {acoes.concluir && <Button variante="secundario" disabled={ocupado} onClick={() => onAcao('concluir')}>Concluir</Button>}
    {acoes.cancelar && <Button variante="destrutivo" disabled={ocupado} onClick={event => onCancelar(event.currentTarget)}>Cancelar</Button>}
  </div>
}
