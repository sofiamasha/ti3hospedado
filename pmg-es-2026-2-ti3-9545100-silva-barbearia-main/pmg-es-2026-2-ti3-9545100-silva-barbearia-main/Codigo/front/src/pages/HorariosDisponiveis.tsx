import { useEffect, useState } from 'react'
import { Button, Card, Field } from '../components/ui'
import { NavegacaoAgendamento } from '../components/NavegacaoAgendamento'
import { api } from '../lib/api'
import type { BarbeiroAgendamento, Disponibilidade, Horario, Servico } from '../lib/types'
import { diaDaSemana, hojeLocal, mensagemErro, rotuloDia } from '../lib/agendamento'

const INTERVALO_MINUTOS = 30

interface Slot {
  hora: string
  disponivel: boolean
}

function paraMinutos(hora: string) {
  const [h, m] = hora.split(':').map(Number)
  return h * 60 + m
}

function paraHora(minutos: number) {
  return `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`
}

function dataValida(valor: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false
  const d = new Date(`${valor}T12:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(valor)
}

export function HorariosDisponiveis() {
  const [barbeiros, setBarbeiros] = useState<BarbeiroAgendamento[]>([])
  const [servicoReferencia, setServicoReferencia] = useState<Servico | null>(null)
  const [barbeiroId, setBarbeiroId] = useState('')
  const [data, setData] = useState(hojeLocal())
  const [slots, setSlots] = useState<Slot[]>([])
  const [carregando, setCarregando] = useState(true)
  const [consultando, setConsultando] = useState(false)
  const [erroCatalogo, setErroCatalogo] = useState('')
  const [erroConsulta, setErroConsulta] = useState('')
  const [recarregar, setRecarregar] = useState(0)

  const barbeiro = barbeiros.find((b) => b.id === barbeiroId)
  const erroData = !data
    ? 'Informe a data.'
    : !dataValida(data)
      ? 'Data inválida.'
      : data < hojeLocal()
        ? 'Selecione uma data a partir de hoje.'
        : ''
  const atendeNoDia = !!barbeiro && !erroData && barbeiro.diasAtendimento.includes(diaDaSemana(data))

  useEffect(() => {
    const controller = new AbortController()
    setCarregando(true)
    setErroCatalogo('')
    Promise.all([
      api<BarbeiroAgendamento[]>('/barbeiros/agendamento', { signal: controller.signal }),
      api<Servico[]>('/servicos', { signal: controller.signal }),
    ])
      .then(([b, s]) => {
        if (controller.signal.aborted) return
        setBarbeiros(b)
        setBarbeiroId((atual) => atual || b[0]?.id || '')
        // A disponibilidade da API depende da duração do serviço: usamos o mais curto,
        // assim um horário conta como livre se ao menos um serviço couber nele.
        setServicoReferencia([...s].sort((x, y) => x.duracao - y.duracao)[0] ?? null)
      })
      .catch((err) => { if (!controller.signal.aborted) setErroCatalogo(mensagemErro(err)) })
      .finally(() => { if (!controller.signal.aborted) setCarregando(false) })
    return () => controller.abort()
  }, [recarregar])

  useEffect(() => {
    const controller = new AbortController()
    setSlots([])
    setErroConsulta('')
    if (!atendeNoDia || !servicoReferencia) { setConsultando(false); return () => controller.abort() }
    setConsultando(true)
    const query = new URLSearchParams({ barbeiroId, servicoId: servicoReferencia.id, data })
    Promise.all([
      api<Horario[]>(`/horarios?barbeiroId=${encodeURIComponent(barbeiroId)}`, { signal: controller.signal }),
      api<Disponibilidade>(`/barbeiros/disponibilidade?${query}`, { signal: controller.signal }),
    ])
      .then(([jornadas, disponibilidade]) => {
        if (controller.signal.aborted) return
        const jornada = jornadas.find((j) => j.diaSemana === diaDaSemana(data))
        if (!jornada) return
        const livres = new Set(disponibilidade.horarios.map((h) => h.hora))
        const grade: Slot[] = []
        const fim = paraMinutos(jornada.horaFim)
        const almoco = jornada.almocoInicio && jornada.almocoFim
          ? { inicio: paraMinutos(jornada.almocoInicio), fim: paraMinutos(jornada.almocoFim) }
          : null
        for (let t = paraMinutos(jornada.horaInicio); t + INTERVALO_MINUTOS <= fim; t += INTERVALO_MINUTOS) {
          // Horários dentro do almoço não aparecem na grade.
          if (almoco && t < almoco.fim && t + INTERVALO_MINUTOS > almoco.inicio) continue
          const hora = paraHora(t)
          grade.push({ hora, disponivel: livres.has(hora) })
        }
        setSlots(grade)
      })
      .catch((err) => { if (!controller.signal.aborted) setErroConsulta(mensagemErro(err)) })
      .finally(() => { if (!controller.signal.aborted) setConsultando(false) })
    return () => controller.abort()
  }, [barbeiroId, data, atendeNoDia, servicoReferencia])

  function mensagemVazia() {
    if (!barbeiro) return 'Selecione um barbeiro.'
    if (erroData) return null
    if (barbeiro.diasAtendimento.length === 0) return 'Este barbeiro ainda não tem dias de atendimento cadastrados.'
    if (!atendeNoDia) {
      return `${barbeiro.nome} não atende às ${rotuloDia[diaDaSemana(data)]}s. Dias de atendimento: ${barbeiro.diasAtendimento.map((d) => rotuloDia[d]).join(', ')}.`
    }
    if (!servicoReferencia) return 'Nenhum serviço disponível no momento.'
    if (slots.length === 0) return 'Não há horários de atendimento nesta data.'
    return null
  }

  const vazio = mensagemVazia()

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Consultar Horários</h1>
        <p className="mt-2 text-slate-500">Escolha o barbeiro e a data para ver os horários disponíveis.</p>
      </div>

      <NavegacaoAgendamento />
      {erroCatalogo ? (
        <div role="alert" className="rounded-xl border border-slate-200 bg-white p-4">
          <p>{erroCatalogo}</p>
          <Button variante="secundario" className="mt-3" onClick={() => setRecarregar((n) => n + 1)}>Tentar novamente</Button>
        </div>
      ) : (
        <Card className="space-y-6">
          {carregando && <p role="status" className="text-sm text-slate-500">Carregando barbeiros…</p>}
          <fieldset disabled={carregando} className="grid min-w-0 gap-4 rounded-lg bg-slate-50 p-4 sm:grid-cols-2">
            <Field label="Barbeiro">
              <select className="appointment-control" value={barbeiroId} required onChange={(e) => setBarbeiroId(e.target.value)}>
                {barbeiros.length === 0 && <option value="">Nenhum barbeiro cadastrado</option>}
                {barbeiros.map((b) => <option key={b.id} value={b.id}>{b.nome}</option>)}
              </select>
            </Field>
            <Field label="Data">
              <input
                type="date"
                className="appointment-control"
                min={hojeLocal()}
                max="9999-12-31"
                value={data}
                required
                onChange={(e) => setData(e.target.value)}
                aria-invalid={!!erroData}
                aria-describedby="erro-data"
              />
            </Field>
            {erroData && <p id="erro-data" role="alert" className="text-sm text-red-700 sm:col-span-2">{erroData}</p>}
          </fieldset>

          <section>
            <h2 className="mb-3 text-lg font-semibold">Horários disponíveis</h2>
            {consultando ? (
              <p role="status" className="text-sm text-slate-500">Consultando horários…</p>
            ) : erroConsulta ? (
              <p role="alert" className="text-sm text-red-700">{erroConsulta}</p>
            ) : vazio ? (
              <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">{vazio}</p>
            ) : erroData ? null : (
              <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {slots.map((s) => (
                  <li
                    key={s.hora}
                    aria-label={`${s.hora} ${s.disponivel ? 'disponível' : 'indisponível'}`}
                    className={`flex min-h-11 items-center justify-center rounded-lg border text-sm font-medium ${
                      s.disponivel
                        ? 'border-slate-200 bg-white text-slate-700'
                        : 'border-slate-200 bg-slate-200 text-slate-400 line-through'
                    }`}
                  >
                    {s.hora}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="flex flex-wrap items-center gap-5 border-t border-slate-100 pt-4 text-sm text-slate-600">
            <span className="flex items-center gap-2"><span className="h-4 w-4 rounded border border-slate-300 bg-white" />Disponível</span>
            <span className="flex items-center gap-2"><span className="h-4 w-4 rounded border border-slate-200 bg-slate-200" />Indisponível</span>
            <span className="text-xs text-slate-500">Horários de Brasília.</span>
          </div>
        </Card>
      )}
    </div>
  )
}
