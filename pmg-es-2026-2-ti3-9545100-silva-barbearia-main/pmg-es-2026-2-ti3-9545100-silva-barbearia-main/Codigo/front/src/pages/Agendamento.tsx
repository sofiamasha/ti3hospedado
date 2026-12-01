import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button, Card, Field } from '../components/ui'
import { StatusBadge } from '../components/AgendamentoResumo'
import { NavegacaoAgendamento } from '../components/NavegacaoAgendamento'
import { api, ApiError } from '../lib/api'
import type { Agendamento as Registro, BarbeiroAgendamento, Disponibilidade, Servico } from '../lib/types'
import { diaDaSemana, hojeLocal, mensagemErro, moeda, rotuloDia } from '../lib/agendamento'

export function Agendamento() {
  const navigate = useNavigate()
  const [servicos, setServicos] = useState<Servico[]>([])
  const [barbeiros, setBarbeiros] = useState<BarbeiroAgendamento[]>([])
  const [servicoId, setServicoId] = useState('')
  const [barbeiroId, setBarbeiroId] = useState('')
  const [data, setData] = useState('')
  const [horario, setHorario] = useState('')
  const [disponibilidade, setDisponibilidade] = useState<{ chave: string; horarios: Disponibilidade['horarios'] }>({ chave: '', horarios: [] })
  const [carregando, setCarregando] = useState(true)
  const [carregandoHorarios, setCarregandoHorarios] = useState(false)
  const [erroCatalogo, setErroCatalogo] = useState('')
  const [erroHorario, setErroHorario] = useState('')
  const [erroData, setErroData] = useState('')
  const [erroEnvio, setErroEnvio] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [recarregar, setRecarregar] = useState(0)
  const [atualizarHorarios, setAtualizarHorarios] = useState(0)
  const envioEmCurso = useRef(false)
  const servico = servicos.find(s => s.id === servicoId)
  const barbeiro = barbeiros.find(b => b.id === barbeiroId)
  const chave = `${servicoId}/${barbeiroId}/${data}`
  const horarios = disponibilidade.chave === chave ? disponibilidade.horarios : []
  const selecionado = horarios.find(h => h.dataHora === horario)
  const podeConfirmar = !!selecionado && !!servico && !!barbeiro && !carregando && !erroCatalogo && !carregandoHorarios && !enviando

  useEffect(() => {
    const controller = new AbortController()
    setCarregando(true)
    setErroCatalogo('')
    Promise.all([
      api<Servico[]>('/servicos', { signal: controller.signal }),
      api<BarbeiroAgendamento[]>('/barbeiros/agendamento', { signal: controller.signal }),
    ]).then(([s, b]) => { if (!controller.signal.aborted) { setServicos(s); setBarbeiros(b) } })
      .catch(err => { if (!controller.signal.aborted) setErroCatalogo(mensagemErro(err)) })
      .finally(() => { if (!controller.signal.aborted) setCarregando(false) })
    return () => controller.abort()
  }, [recarregar])

  useEffect(() => {
    const controller = new AbortController()
    setHorario('')
    setErroHorario('')
    setDisponibilidade({ chave: '', horarios: [] })
    if (!servicoId || !barbeiroId || !data) { setCarregandoHorarios(false); return () => controller.abort() }
    setCarregandoHorarios(true)
    const query = new URLSearchParams({ servicoId, barbeiroId, data })
    api<Disponibilidade>(`/barbeiros/disponibilidade?${query}`, { signal: controller.signal })
      .then(resultado => { if (!controller.signal.aborted) setDisponibilidade({ chave, horarios: resultado.horarios }) })
      .catch(err => { if (!controller.signal.aborted) setErroHorario(mensagemErro(err)) })
      .finally(() => { if (!controller.signal.aborted) setCarregandoHorarios(false) })
    return () => controller.abort()
  }, [servicoId, barbeiroId, data, chave, atualizarHorarios, servico?.preco, servico?.duracao])

  function escolherData(valor: string) {
    setHorario('')
    setErroData('')
    setErroEnvio('')
    if (valor && (valor < hojeLocal() || !barbeiro?.diasAtendimento.includes(diaDaSemana(valor)))) {
      setData('')
      setErroData(valor < hojeLocal() ? 'Selecione uma data a partir de hoje.' : 'O profissional não atende nesse dia. Escolha um dos dias indicados abaixo.')
      return
    }
    setData(valor)
  }

  async function confirmar(e: FormEvent) {
    e.preventDefault()
    if (!podeConfirmar || envioEmCurso.current) return
    envioEmCurso.current = true
    setEnviando(true)
    setErroEnvio('')
    try {
      await api<Registro>('/agendamentos', { method: 'POST', body: {
        servicoId, barbeiroId, dataHora: horario, precoEsperado: servico!.preco, duracaoEsperada: servico!.duracao,
      } })
      navigate('/agendamentos', { replace: true, state: { mensagem: 'Agendamento realizado com sucesso!' } })
    } catch (err) {
      setErroEnvio(mensagemErro(err))
      if (err instanceof ApiError && [400, 404, 409].includes(err.status)) {
        setHorario('')
        setRecarregar(n => n + 1)
        setAtualizarHorarios(n => n + 1)
      }
    } finally { envioEmCurso.current = false; setEnviando(false) }
  }

  return <div className="space-y-6">
    <div>
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Agendamento de Atendimento</h1>
      <p className="mt-2 text-slate-500">Selecione os detalhes abaixo para agendar seu horário.</p>
    </div>
    <NavegacaoAgendamento />
    {erroCatalogo && <div role="alert" className="rounded-xl border border-slate-200 bg-white p-4">
      <p>{erroCatalogo}</p><Button variante="secundario" className="mt-3" onClick={() => setRecarregar(n => n + 1)}>Tentar novamente</Button>
    </div>}
    <form onSubmit={confirmar} className="grid items-stretch gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
      <Card className="min-w-0">
        <h2 className="sr-only">Detalhes do atendimento</h2>
        {carregando && <p role="status" className="mb-4 text-sm text-slate-500">Carregando serviços e profissionais…</p>}
        <fieldset disabled={carregando || !!erroCatalogo || enviando} className="min-w-0 space-y-5">
          <Field label="Serviço Desejado">
            <select className="appointment-control" value={servicoId} required onChange={e => { setServicoId(e.target.value); setHorario(''); setErroEnvio('') }}>
              <option value="">Selecione um serviço</option>
              {servicos.map(s => <option key={s.id} value={s.id}>{s.nome} · {s.duracao} min · {moeda(s.preco)}</option>)}
            </select>
          </Field>
          {!carregando && !erroCatalogo && servicos.length === 0 && <p className="text-sm text-slate-500">Nenhum serviço disponível no momento.</p>}
          <Field label="Profissional / Barbeiro">
            <select className="appointment-control" value={barbeiroId} required onChange={e => { setBarbeiroId(e.target.value); setData(''); setHorario(''); setErroData(''); setErroEnvio('') }}>
              <option value="">Selecione um profissional</option>
              {barbeiros.map(b => <option key={b.id} value={b.id}>{b.nome}</option>)}
            </select>
          </Field>
          {!carregando && !erroCatalogo && barbeiros.length === 0 && <p className="text-sm text-slate-500">Nenhum profissional disponível no momento.</p>}
          <section aria-label="Data e horários do atendimento" className="min-w-0 space-y-4 border-t border-slate-100 pt-5">
          <Field label="Data do Agendamento">
            <input type="date" className="appointment-control" min={hojeLocal()} max="9999-12-31" value={data} required
              disabled={!barbeiro || barbeiro.diasAtendimento.length === 0} onChange={e => escolherData(e.target.value)}
              aria-invalid={!!erroData} aria-describedby={`dias-atendimento${erroData ? ' erro-data' : ''}`} />
          </Field>
          {erroData && <p id="erro-data" role="alert" className="text-sm text-slate-700">{erroData}</p>}
          <p id="dias-atendimento" className="text-sm text-slate-500">
            {barbeiro ? (barbeiro.diasAtendimento.length ? `Atendimento: ${barbeiro.diasAtendimento.map(d => rotuloDia[d]).join(', ')}.` : 'Este profissional ainda não tem dias de atendimento cadastrados.') : 'Selecione um profissional para consultar os dias de atendimento.'}
          </p>
          <fieldset className="min-w-0">
            <legend className="mb-3 text-sm font-medium text-slate-700">Horários Disponíveis</legend>
            {carregandoHorarios ? <p role="status" className="text-sm text-slate-500">Consultando horários…</p>
              : erroHorario ? <div role="alert" className="space-y-2"><p className="text-sm">{erroHorario}</p><Button type="button" variante="secundario" onClick={() => setAtualizarHorarios(n => n + 1)}>Consultar novamente</Button></div>
              : !data || !servicoId ? <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">Selecione serviço, profissional e data para ver os horários.</p>
              : horarios.length === 0 ? <p role="status" className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">Não há horários disponíveis nesta data. Escolha outro dia.</p>
              : <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                {horarios.map(h => <button key={h.dataHora} type="button" aria-pressed={horario === h.dataHora} onClick={() => { setHorario(h.dataHora); setErroEnvio('') }}
                  className={`min-h-11 rounded-lg border px-3 py-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${horario === h.dataHora ? 'border-[#0284c7] bg-[#0284c7] text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-sky-300 hover:bg-sky-50'}`}>{h.hora}</button>)}
              </div>}
          </fieldset>
          </section>
        </fieldset>
        <p className="mt-5 text-sm text-slate-500">Horários de Brasília.</p>
      </Card>
      <aside aria-label="Resumo do agendamento" className="min-w-0">
        <Card className="flex h-full flex-col">
          <h2 className="mb-6 text-lg font-semibold">Resumo do Agendamento</h2>
          <dl className="space-y-4 text-sm">
            {[['Serviço', servico?.nome ?? 'Selecione um serviço'], ['Profissional', barbeiro?.nome ?? 'Selecione um profissional'],
              ['Data', data ? data.split('-').reverse().join('/') : 'Selecione uma data'],
              ['Horário', selecionado?.hora ?? 'Selecione um horário'],
              ['Duração Estimada', servico ? `${servico.duracao} min` : '—']].map(([label, valor]) => <div key={label} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-4"><dt className="text-slate-500">{label}</dt><dd className="break-words text-right font-medium">{valor}</dd></div>)}
            <div className="flex items-center justify-between gap-4"><dt className="text-slate-500">Status prévio</dt><dd><StatusBadge status="PENDENTE" /></dd></div>
          </dl>
          <div className="mt-auto pt-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-5"><span className="text-sm font-semibold text-sky-700">Valor Total</span><strong className="text-2xl text-sky-700">{servico ? moeda(servico.preco) : '—'}</strong></div>
          {erroEnvio && <p role="alert" className="mb-4 rounded-lg bg-slate-100 p-3 text-sm text-slate-700">{erroEnvio}</p>}
          <Button type="submit" variante="azul" className="w-full" disabled={!podeConfirmar}>{enviando ? 'Confirmando…' : 'Confirmar Agendamento'}</Button>
          {enviando ? <Button type="button" variante="secundario" disabled className="mt-3 w-full">Cancelar / Voltar</Button>
            : <Link to="/" className="mt-3 flex min-h-11 items-center justify-center rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">Cancelar / Voltar</Link>}
          </div>
        </Card>
      </aside>
    </form>
  </div>
}
