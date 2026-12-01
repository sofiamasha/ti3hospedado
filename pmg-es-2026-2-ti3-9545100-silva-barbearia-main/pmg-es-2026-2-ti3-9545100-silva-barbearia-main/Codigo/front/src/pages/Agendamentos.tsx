import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { Button, Card, Field } from '../components/ui'
import { Modal } from '../components/Modal'
import { AgendamentoResumo, StatusBadge } from '../components/AgendamentoResumo'
import { NavegacaoAgendamento } from '../components/NavegacaoAgendamento'
import { api } from '../lib/api'
import { dataHoraFormatada, mensagemErro, moeda } from '../lib/agendamento'
import type { Agendamento } from '../lib/types'

// Atendimentos concluídos ou cancelados não podem mais ser cancelados pelo cliente.
const podeCancelar = (item: Agendamento) => item.status === 'PENDENTE' || item.status === 'CONFIRMADO'

export function Agendamentos() {
  const { usuario } = useAuth()
  const location = useLocation()
  const [lista, setLista] = useState<Agendamento[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [recarregar, setRecarregar] = useState(0)
  const [selecionado, setSelecionado] = useState<Agendamento | null>(null)
  const [cancelar, setCancelar] = useState(false)
  const [acaoAbrindo, setAcaoAbrindo] = useState<'visualizar' | 'cancelar'>('visualizar')
  const [abrindoId, setAbrindoId] = useState('')
  const [motivo, setMotivo] = useState('')
  const [erroModal, setErroModal] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [sucesso, setSucesso] = useState((location.state as { mensagem?: string } | null)?.mensagem ?? '')
  const envioEmCurso = useRef(false)
  const detalheController = useRef<AbortController | null>(null)
  const botaoOrigem = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    setCarregando(true)
    setErro('')
    api<Agendamento[]>(`/agendamentos/cliente/${usuario!.sub}`, { signal: controller.signal })
      .then(resultado => { if (!controller.signal.aborted) setLista(resultado) })
      .catch(err => { if (!controller.signal.aborted) setErro(mensagemErro(err)) })
      .finally(() => { if (!controller.signal.aborted) setCarregando(false) })
    return () => { controller.abort(); detalheController.current?.abort() }
  }, [usuario, recarregar])

  async function abrir(item: Agendamento, botao: HTMLButtonElement, acao: 'visualizar' | 'cancelar') {
    botaoOrigem.current = botao
    detalheController.current?.abort()
    const controller = new AbortController()
    detalheController.current = controller
    setAbrindoId(item.id)
    setAcaoAbrindo(acao)
    setErro('')
    try {
      const detalhe = await api<Agendamento>(`/agendamentos/${item.id}`, { signal: controller.signal })
      if (controller.signal.aborted) return
      setLista(atual => atual.map(registro => registro.id === detalhe.id ? detalhe : registro))
      setCancelar(acao === 'cancelar' && podeCancelar(detalhe))
      setSelecionado(detalhe)
      setMotivo('')
      setErroModal('')
    } catch (err) { if (!controller.signal.aborted) setErro(mensagemErro(err)) }
    finally { if (!controller.signal.aborted) setAbrindoId('') }
  }

  async function confirmarCancelamento() {
    if (!selecionado || envioEmCurso.current) return
    envioEmCurso.current = true
    setEnviando(true)
    setErroModal('')
    try {
      const atualizado = await api<Agendamento>(`/agendamentos/${selecionado.id}/cancelar`, {
        method: 'PUT', body: { motivoCancelamento: motivo.trim() || undefined },
      })
      setLista(atual => atual.map(item => item.id === atualizado.id ? atualizado : item))
      setSelecionado(null)
      setSucesso('Agendamento cancelado. O horário foi liberado.')
    } catch (err) { setErroModal(mensagemErro(err)) }
    finally { envioEmCurso.current = false; setEnviando(false) }
  }

  return <div className="space-y-6">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Meus agendamentos</h1>
        <p className="mt-2 text-slate-500">Consulte os detalhes dos seus atendimentos ou cancele uma reserva nesta mesma lista.</p>
      </div>
      <Link to="/agendamento" className="btn btn--primario">Novo Agendamento</Link>
    </div>
    <NavegacaoAgendamento />
    {sucesso && <p role="status" className="rounded-lg border border-sky-200 bg-sky-50 p-4 text-sm text-sky-800">{sucesso}</p>}
    {erro && <div role="alert" className="rounded-lg border border-slate-200 bg-white p-4"><p>{erro}</p><Button variante="secundario" className="mt-3" onClick={() => setRecarregar(n => n + 1)}>Tentar novamente</Button></div>}
    <Card>
      <div className="mb-5 flex items-center justify-between gap-3"><h2 className="font-semibold">Histórico de atendimentos</h2><span className="text-sm text-slate-500">{carregando ? '…' : `${lista.length} atendimento(s)`}</span></div>
      {carregando ? <p role="status" className="py-8 text-center text-slate-500">Carregando agendamentos…</p>
        : !erro && lista.length === 0 ? <div className="rounded-xl bg-slate-50 px-4 py-10 text-center">
          <p className="font-medium text-slate-700">Você ainda não tem agendamentos.</p>
          <p className="mt-2 text-sm text-slate-500">Quando precisar, reserve seu próximo atendimento pelo menu Agendamento.</p>
        </div>
        : <ul className="divide-y divide-slate-100">
          {lista.map(item => <li key={item.id} className="grid gap-4 py-5 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_auto]">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-3"><h3 className="break-words font-semibold">{item.servico.nome}</h3><StatusBadge status={item.status} /></div>
              <p className="text-sm font-medium text-slate-700">{dataHoraFormatada(item.dataHora)}</p>
              <p className="break-words text-sm text-slate-500">{item.barbeiro.nome} · {item.duracao} min · <span className="font-medium text-slate-700">{moeda(item.precoTotal)}</span></p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variante="secundario" disabled={!!abrindoId} onClick={e => void abrir(item, e.currentTarget, 'visualizar')} className="flex-1 sm:flex-none">
                {abrindoId === item.id && acaoAbrindo === 'visualizar' ? 'Carregando…' : 'Visualizar'}
              </Button>
              {podeCancelar(item) && <Button variante="destrutivo" disabled={!!abrindoId} onClick={e => void abrir(item, e.currentTarget, 'cancelar')} className="flex-1 sm:flex-none">
                {abrindoId === item.id && acaoAbrindo === 'cancelar' ? 'Carregando…' : 'Cancelar'}
              </Button>}
            </div>
          </li>)}
        </ul>}
    </Card>
    <Link to="/" className="inline-flex min-h-11 items-center text-sm font-medium text-sky-700 hover:underline">Voltar ao painel</Link>
    {selecionado && <Modal titulo={cancelar ? 'Cancelar este agendamento?' : 'Detalhes do agendamento'} onClose={() => setSelecionado(null)} ocupado={enviando} returnFocus={botaoOrigem.current}>
      <AgendamentoResumo agendamento={selecionado} />
      {cancelar ? <form onSubmit={e => { e.preventDefault(); void confirmarCancelamento() }} className="mt-5 space-y-4">
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-600">Ao confirmar, sua reserva será cancelada e o horário ficará disponível para outros clientes.</p>
        <Field label="Motivo do Cancelamento (Opcional)"><textarea className="appointment-control" rows={3} maxLength={1000} value={motivo} disabled={enviando} onChange={e => setMotivo(e.target.value)} placeholder="Se desejar, conte o motivo do cancelamento." /></Field>
        {erroModal && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-600">{erroModal}</p>}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button type="button" variante="secundario" disabled={enviando} onClick={() => setSelecionado(null)} autoFocus>Voltar / Manter Agendamento</Button>
          <Button type="submit" variante="destrutivo" disabled={enviando}>{enviando ? 'Cancelando…' : 'Confirmar Cancelamento'}</Button>
        </div>
      </form> : <Button variante="azul" className="mt-6 w-full sm:w-auto" onClick={() => setSelecionado(null)} autoFocus>Voltar / Fechar</Button>}
    </Modal>}
  </div>
}
