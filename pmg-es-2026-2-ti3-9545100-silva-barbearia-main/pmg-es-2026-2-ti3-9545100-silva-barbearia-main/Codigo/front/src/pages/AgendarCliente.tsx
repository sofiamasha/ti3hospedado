import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { ClienteAutocomplete } from '../components/ClienteAutocomplete'
import { Button, Card, Field, Textarea } from '../components/ui'
import { api, ApiError } from '../lib/api'
import { diaDaSemana, hojeLocal, mensagemErro, moeda, rotuloDia } from '../lib/agendamento'
import type { Agendamento, BarbeiroAgendamento, ClienteResumo, Disponibilidade, Servico } from '../lib/types'

export function AgendarCliente() {
  const { usuario } = useAuth()
  const navigate = useNavigate()
  const envioEmCurso = useRef(false)
  const [clientesSelecionado, setClienteSelecionado] = useState<ClienteResumo | null>(null)
  const [servicos, setServicos] = useState<Servico[]>([])
  const [barbeiros, setBarbeiros] = useState<BarbeiroAgendamento[]>([])
  const [servicoId, setServicoId] = useState('')
  const [barbeiroId, setBarbeiroId] = useState('')
  const [data, setData] = useState('')
  const [horario, setHorario] = useState('')
  const [observacoes, setObservacoes] = useState('')
  const [disponibilidade, setDisponibilidade] = useState<{ chave: string; horarios: Disponibilidade['horarios'] }>({ chave: '', horarios: [] })
  const [carregando, setCarregando] = useState(true)
  const [carregandoHorarios, setCarregandoHorarios] = useState(false)
  const [erroCatalogo, setErroCatalogo] = useState('')
  const [erroData, setErroData] = useState('')
  const [erroHorario, setErroHorario] = useState('')
  const [erroEnvio, setErroEnvio] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [recarregar, setRecarregar] = useState(0)
  const [atualizarHorarios, setAtualizarHorarios] = useState(0)

  const servico = servicos.find(item => item.id === servicoId)
  const barbeiro = barbeiros.find(item => item.id === barbeiroId)
  const chave = `${servicoId}/${barbeiroId}/${data}`
  const horarios = disponibilidade.chave === chave ? disponibilidade.horarios : []
  const horarioSelecionado = horarios.find(item => item.dataHora === horario)
  const podeConfirmar = !!clientesSelecionado && !!servico && !!barbeiro && !!horarioSelecionado
    && !carregando && !carregandoHorarios && !enviando && !erroCatalogo

  useEffect(() => {
    const controller = new AbortController()
    setCarregando(true)
    setErroCatalogo('')
    Promise.all([
      api<Servico[]>('/servicos', { signal: controller.signal }),
      api<BarbeiroAgendamento[]>('/barbeiros/agendamento', { signal: controller.signal }),
    ]).then(([listaServicos, listaBarbeiros]) => {
      if (controller.signal.aborted) return
      setServicos(listaServicos)
      setBarbeiros(listaBarbeiros)
      if (usuario?.role === 'BARBEIRO' && listaBarbeiros.some(item => item.id === usuario.sub)) {
        setBarbeiroId(atual => atual || usuario.sub)
      }
    }).catch(error => {
      if (!controller.signal.aborted) setErroCatalogo(mensagemErro(error))
    }).finally(() => {
      if (!controller.signal.aborted) setCarregando(false)
    })
    return () => controller.abort()
  }, [recarregar, usuario?.role, usuario?.sub])

  useEffect(() => {
    const controller = new AbortController()
    setHorario('')
    setErroHorario('')
    setDisponibilidade({ chave: '', horarios: [] })
    if (!servicoId || !barbeiroId || !data) {
      setCarregandoHorarios(false)
      return () => controller.abort()
    }
    setCarregandoHorarios(true)
    const query = new URLSearchParams({ servicoId, barbeiroId, data })
    api<Disponibilidade>(`/barbeiros/disponibilidade?${query}`, { signal: controller.signal })
      .then(resultado => { if (!controller.signal.aborted) setDisponibilidade({ chave, horarios: resultado.horarios }) })
      .catch(error => { if (!controller.signal.aborted) setErroHorario(mensagemErro(error)) })
      .finally(() => { if (!controller.signal.aborted) setCarregandoHorarios(false) })
    return () => controller.abort()
  }, [servicoId, barbeiroId, data, chave, atualizarHorarios])

  function escolherBarbeiro(id: string) {
    setBarbeiroId(id)
    setData('')
    setHorario('')
    setErroData('')
    setErroEnvio('')
  }

  function escolherData(valor: string) {
    setHorario('')
    setErroData('')
    setErroEnvio('')
    if (valor && valor < hojeLocal()) {
      setData('')
      setErroData('Selecione uma data a partir de hoje.')
      return
    }
    if (valor && barbeiro && !barbeiro.diasAtendimento.includes(diaDaSemana(valor))) {
      setData('')
      setErroData('O profissional não atende nesse dia. Escolha um dos dias indicados abaixo.')
      return
    }
    setData(valor)
  }

  const retornoAgenda = useMemo(() => {
    const query = new URLSearchParams()
    if (data) query.set('data', data)
    if (usuario?.role === 'ADMIN' && barbeiroId) query.set('barbeiroId', barbeiroId)
    const sufixo = query.toString()
    return `/minha-agenda${sufixo ? `?${sufixo}` : ''}`
  }, [barbeiroId, data, usuario?.role])

  async function confirmar(event: FormEvent) {
    event.preventDefault()
    setErroEnvio('')
    if (!podeConfirmar || envioEmCurso.current) {
      setErroEnvio('Selecione cliente, serviço, barbeiro, data e horário antes de confirmar.')
      return
    }
    envioEmCurso.current = true
    setEnviando(true)
    try {
      await api<Agendamento>('/agendamentos/interno', {
        method: 'POST',
        body: {
          clienteId: clientesSelecionado.id,
          servicoId,
          barbeiroId,
          dataHora: horario,
          observacoes: observacoes.trim() || undefined,
          precoEsperado: servico.preco,
          duracaoEsperada: servico.duracao,
        },
      })
      navigate(retornoAgenda, { replace: true, state: { mensagem: 'Agendamento realizado com sucesso!' } })
    } catch (error) {
      setErroEnvio(mensagemErro(error))
      if (error instanceof ApiError && [400, 404, 409].includes(error.status)) {
        setHorario('')
        setRecarregar(atual => atual + 1)
        setAtualizarHorarios(atual => atual + 1)
      }
    } finally {
      envioEmCurso.current = false
      setEnviando(false)
    }
  }

  return <div data-ui className="space-y-6">
    <header>
      <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Agendar Horário para Cliente</h1>
      <p className="mt-2 text-slate-500">Registre um atendimento pesquisando um cliente cadastrado por telefone ou nome.</p>
    </header>

    {erroCatalogo && <div role="alert" className="rounded-xl border border-slate-200 bg-white p-4">
      <p>{erroCatalogo}</p>
      <Button variante="secundario" className="mt-3" onClick={() => setRecarregar(atual => atual + 1)}>Tentar novamente</Button>
    </div>}

    <form onSubmit={confirmar} className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.65fr)_minmax(18rem,1fr)]">
      <Card className="min-w-0">
        <h2 className="sr-only">Dados do agendamento</h2>
        {carregando && <p role="status" className="mb-4 text-sm text-slate-500">Carregando serviços e profissionais…</p>}
        <fieldset disabled={carregando || !!erroCatalogo || enviando} className="min-w-0 space-y-5">
          <ClienteAutocomplete cliente={clientesSelecionado} onChange={setClienteSelecionado} />

          <Field label="Serviço">
            <select className="appointment-control" value={servicoId} required onChange={event => {
              setServicoId(event.target.value)
              setHorario('')
              setErroEnvio('')
            }}>
              <option value="">Selecione um serviço</option>
              {servicos.map(item => <option key={item.id} value={item.id}>{item.nome} ({moeda(item.preco)})</option>)}
            </select>
          </Field>

          <Field label="Barbeiro">
            <select className="appointment-control" value={barbeiroId} required onChange={event => escolherBarbeiro(event.target.value)}>
              <option value="">Selecione um barbeiro</option>
              {barbeiros.map(item => <option key={item.id} value={item.id}>{item.nome}</option>)}
            </select>
          </Field>

          <Field label="Data">
            <input type="date" className="appointment-control" min={hojeLocal()} max="9999-12-31" value={data} required
              disabled={!barbeiro || barbeiro.diasAtendimento.length === 0} onChange={event => escolherData(event.target.value)}
              aria-invalid={!!erroData} aria-describedby={`dias-atendimento-interno${erroData ? ' erro-data-interno' : ''}`} />
          </Field>
          {erroData && <p id="erro-data-interno" role="alert" className="text-sm text-slate-700">{erroData}</p>}
          <p id="dias-atendimento-interno" className="text-sm text-slate-500">
            {barbeiro ? (barbeiro.diasAtendimento.length ? `Atendimento: ${barbeiro.diasAtendimento.map(dia => rotuloDia[dia]).join(', ')}.` : 'Este barbeiro ainda não possui jornada cadastrada.') : 'Selecione um barbeiro para consultar a jornada.'}
          </p>

          <fieldset className="min-w-0 pt-2">
            <legend className="mb-3 text-sm font-medium text-slate-700">Horário</legend>
            {carregandoHorarios ? <p role="status" className="text-sm text-slate-500">Consultando horários…</p>
              : erroHorario ? <div role="alert"><p className="text-sm">{erroHorario}</p><Button type="button" variante="secundario" className="mt-2" onClick={() => setAtualizarHorarios(atual => atual + 1)}>Consultar novamente</Button></div>
              : !data || !servicoId ? <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">Selecione serviço, barbeiro e data para consultar os horários vagos.</p>
              : horarios.length === 0 ? <p role="status" className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">Não há horários disponíveis nesta data.</p>
              : <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {horarios.map(item => <button key={item.dataHora} type="button" aria-pressed={horario === item.dataHora}
                  onClick={() => { setHorario(item.dataHora); setErroEnvio('') }}
                  className={`min-h-11 rounded-lg border px-3 py-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${horario === item.dataHora ? 'border-slate-950 bg-slate-950 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50'}`}>
                  {item.hora}
                </button>)}
              </div>}
          </fieldset>

          <Field label="Observações (Opcional)">
            <Textarea value={observacoes} maxLength={1000} placeholder="Ex: Agendado presencialmente na recepção"
              onChange={event => setObservacoes(event.target.value)} />
          </Field>
        </fieldset>
      </Card>

      <aside aria-label="Resumo do agendamento" className="min-w-0 lg:sticky lg:top-6">
        <Card>
          <h2 className="mb-6 text-lg font-semibold">Resumo do Agendamento</h2>
          <dl className="space-y-4 text-sm">
            {[
              ['Cliente', clientesSelecionado?.nome ?? 'Selecione um cliente'],
              ['Telefone', clientesSelecionado?.telefone ?? '—'],
              ['Serviço', servico?.nome ?? 'Selecione um serviço'],
              ['Barbeiro', barbeiro?.nome ?? 'Selecione um barbeiro'],
              ['Data', data ? data.split('-').reverse().join('/') : 'Selecione uma data'],
              ['Horário', horarioSelecionado?.hora ?? 'Selecione um horário'],
            ].map(([rotulo, valor]) => <div key={rotulo} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-4">
              <dt className="text-slate-500">{rotulo}</dt>
              <dd className="break-words text-right font-medium text-slate-900">{valor}</dd>
            </div>)}
          </dl>
          <div className="mt-6 flex items-center justify-between gap-4 rounded-lg bg-slate-50 p-4">
            <span className="font-semibold">Valor Total</span>
            <strong className="text-2xl text-slate-950">{servico ? moeda(servico.preco) : '—'}</strong>
          </div>
          {erroEnvio && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{erroEnvio}</p>}
          <Button type="submit" className="mt-5 w-full" disabled={!podeConfirmar}>{enviando ? 'Confirmando…' : 'Confirmar Agendamento'}</Button>
          {enviando ? <Button type="button" variante="secundario" className="mt-3 w-full" disabled>Cancelar</Button>
            : <Link to={retornoAgenda} className="mt-3 flex min-h-11 items-center justify-center rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50">Cancelar</Link>}
        </Card>
      </aside>
    </form>
  </div>
}
