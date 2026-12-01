import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AgendamentoResumo, StatusBadge } from '../components/AgendamentoResumo'
import { Modal } from '../components/Modal'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { Alert, Button, Card, Field, Input, Kpi, PageHeader } from '../components/ui'
import { api } from '../lib/api'
import { dataHoraFormatada, FUSO, mensagemErro, moeda } from '../lib/agendamento'
import type { AgendamentoConsulta, AgendamentoDetalhes, StatusAgendamento } from '../lib/types'

interface Filtros {
  cliente: string
  data: string
  barbeiroId: string
  servicoId: string
  status: string
}
interface Opcoes {
  servicos: Array<{ id: string; nome: string; ativo: boolean }>
  status: StatusAgendamento[]
}
const filtrosIniciais: Filtros = { cliente: '', data: '', barbeiroId: '', servicoId: '', status: '' }
const rotulosStatus: Record<StatusAgendamento, string> = {
  PENDENTE: 'Pendente', CONFIRMADO: 'Confirmado', CONCLUIDO: 'Concluído', CANCELADO: 'Cancelado',
}
const formasPagamento = {
  PIX: 'Pix', DINHEIRO: 'Dinheiro', CARTAO_CREDITO: 'Cartão de crédito', CARTAO_DEBITO: 'Cartão de débito',
}
const horario = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' })
const dia = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, dateStyle: 'short' })
const dataExtensa = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, dateStyle: 'long' })

export function ConsultarAgendamentos() {
  const [filtros, setFiltros] = useState<Filtros>(filtrosIniciais)
  const [consulta, setConsulta] = useState<Filtros>(filtrosIniciais)
  const [lista, setLista] = useState<AgendamentoConsulta[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [opcoes, setOpcoes] = useState<Opcoes>({ servicos: [], status: [] })
  const [barbeiros, setBarbeiros] = useState<Array<{ id: string; nome: string }>>([])
  const [carregandoOpcoes, setCarregandoOpcoes] = useState(true)
  const [erroOpcoes, setErroOpcoes] = useState('')
  const [recarregarOpcoes, setRecarregarOpcoes] = useState(0)
  const [selecionado, setSelecionado] = useState<string | null>(null)
  const [detalhes, setDetalhes] = useState<AgendamentoDetalhes | null>(null)
  const [carregandoDetalhes, setCarregandoDetalhes] = useState(false)
  const [erroDetalhes, setErroDetalhes] = useState('')
  const [recarregarDetalhes, setRecarregarDetalhes] = useState(0)
  const botaoDetalhes = useRef<HTMLElement | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    setCarregandoOpcoes(true)
    setErroOpcoes('')
    Promise.all([
      api<Opcoes>('/agendamentos/consulta/filtros', { signal: controller.signal }),
      api<Array<{ id: string; nome: string }>>('/barbeiros', { signal: controller.signal }),
    ]).then(([dados, profissionais]) => {
      if (controller.signal.aborted) return
      setOpcoes(dados)
      setBarbeiros(profissionais)
    }).catch(error => {
      if (!controller.signal.aborted) setErroOpcoes(mensagemErro(error))
    }).finally(() => {
      if (!controller.signal.aborted) setCarregandoOpcoes(false)
    })
    return () => controller.abort()
  }, [recarregarOpcoes])

  useEffect(() => {
    const controller = new AbortController()
    setCarregando(true)
    setErro('')
    const parametros = new URLSearchParams()
    Object.entries(consulta).forEach(([campo, valor]) => { if (valor) parametros.set(campo, valor) })
    api<AgendamentoConsulta[]>(`/agendamentos/consulta?${parametros}`, { signal: controller.signal })
      .then(dados => { if (!controller.signal.aborted) setLista(dados) })
      .catch(error => { if (!controller.signal.aborted) setErro(mensagemErro(error)) })
      .finally(() => { if (!controller.signal.aborted) setCarregando(false) })
    return () => controller.abort()
  }, [consulta])

  useEffect(() => {
    if (!selecionado) return
    const controller = new AbortController()
    setDetalhes(null)
    setErroDetalhes('')
    setCarregandoDetalhes(true)
    api<AgendamentoDetalhes>(`/agendamentos/consulta/${selecionado}`, { signal: controller.signal })
      .then(dados => { if (!controller.signal.aborted) setDetalhes(dados) })
      .catch(error => { if (!controller.signal.aborted) setErroDetalhes(mensagemErro(error)) })
      .finally(() => { if (!controller.signal.aborted) setCarregandoDetalhes(false) })
    return () => controller.abort()
  }, [selecionado, recarregarDetalhes])

  // Indicadores derivados apenas da lista já carregada.
  const ativos = lista.filter(item => item.status !== 'CANCELADO')
  const totalConfirmados = lista.filter(item => item.status === 'CONFIRMADO').length
  const totalConcluidos = lista.filter(item => item.status === 'CONCLUIDO').length
  const valorPrevisto = ativos.reduce((total, item) => total + Number(item.precoTotal), 0)

  function consultar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setConsulta({ ...filtros, cliente: filtros.cliente.trim() })
  }

  function limpar() {
    setFiltros({ ...filtrosIniciais })
    setConsulta({ ...filtrosIniciais })
  }

  function atualizar(campo: keyof Filtros, valor: string) {
    setFiltros(atual => ({ ...atual, [campo]: valor }))
  }

  return <div className="space-y-6">
    <PageHeader
      subtitulo="Administração · Agenda"
      titulo="Consultar Agendamentos"
      descricao="Consulte os atendimentos registrados utilizando os filtros abaixo."
      acoes={<Link to="/agendar-cliente" className="btn btn--primario"><Icon nome="calendarioMais" />Novo agendamento</Link>}
    />

    <Card>
      <form onSubmit={consultar} className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Filtros de agendamentos">
        <Field label="Cliente (Nome ou telefone)">
          <Input placeholder="Buscar cliente..." maxLength={100} value={filtros.cliente} onChange={event => atualizar('cliente', event.target.value)} />
        </Field>
        <Field label="Data">
          <Input type="date" min="0001-01-01" max="9999-12-31" value={filtros.data} onChange={event => atualizar('data', event.target.value)} />
        </Field>
        <Field label="Barbeiro">
          <select className="appointment-control" disabled={carregandoOpcoes || !!erroOpcoes} value={filtros.barbeiroId} onChange={event => atualizar('barbeiroId', event.target.value)}>
            <option value="">Todos os barbeiros</option>
            {barbeiros.map(item => <option key={item.id} value={item.id}>{item.nome}</option>)}
          </select>
        </Field>
        <Field label="Serviço">
          <select className="appointment-control" disabled={carregandoOpcoes || !!erroOpcoes} value={filtros.servicoId} onChange={event => atualizar('servicoId', event.target.value)}>
            <option value="">Todos os serviços</option>
            {opcoes.servicos.map(item => <option key={item.id} value={item.id}>{item.nome}{item.ativo ? '' : ' (inativo)'}</option>)}
          </select>
        </Field>
        <Field label="Status">
          <select className="appointment-control" disabled={carregandoOpcoes || !!erroOpcoes} value={filtros.status} onChange={event => atualizar('status', event.target.value)}>
            <option value="">Todos os status</option>
            {opcoes.status.map(status => <option key={status} value={status}>{rotulosStatus[status]}</option>)}
          </select>
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variante="secundario" onClick={limpar}>Limpar filtros</Button>
          <Button type="submit" disabled={carregando}><Icon nome="busca" />Consultar</Button>
        </div>
      </form>
      {carregandoOpcoes && <p role="status" className="mt-4 text-sm text-texto-suave">Carregando filtros…</p>}
      {erroOpcoes && <div className="mt-4"><Alert>
        <p>Não foi possível carregar os filtros: {erroOpcoes}</p>
        <Button variante="secundario" className="mt-2" onClick={() => setRecarregarOpcoes(atual => atual + 1)}>Recarregar filtros</Button>
      </Alert></div>}
    </Card>

    <section aria-label="Resultado da consulta" aria-busy={carregando}>
      {carregando ? <p role="status" className="empty-state">Carregando agendamentos…</p>
        : erro ? <Alert>
          <p>{erro}</p>
          <Button variante="secundario" className="mt-3" onClick={() => setConsulta(atual => ({ ...atual }))}>Tentar novamente</Button>
        </Alert>
        : <>
          <dl className="kpi-grid mb-6">
            <Kpi icone="calendario" rotulo="Agendamentos" valor={lista.length} />
            <Kpi icone="confirmado" rotulo="Confirmados" valor={totalConfirmados} />
            <Kpi icone="tesoura" rotulo="Concluídos" valor={totalConcluidos} />
            <Kpi icone="dinheiro" rotulo="Valor previsto" valor={moeda(valorPrevisto)} legenda="Sem cancelados" />
          </dl>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 text-sm">
            <p role="status" className="section-title">{lista.length} {lista.length === 1 ? 'agendamento encontrado' : 'agendamentos encontrados'}</p>
            <p className="text-texto-suave">{consulta.data ? dataExtensa.format(new Date(`${consulta.data}T12:00:00Z`)) : 'Todas as datas'}</p>
          </div>
          <div className="table-wrap">
            <table className="data-table min-w-[760px]">
              <caption className="sr-only">Agendamentos encontrados na consulta</caption>
              <thead><tr>
                {['Horário', 'Cliente', 'Serviço', 'Barbeiro', 'Status', 'Ações'].map(titulo => <th key={titulo} scope="col">{titulo}</th>)}
              </tr></thead>
              <tbody>{lista.length === 0 ? <tr><td colSpan={6} className="py-10 text-center text-texto-suave">Nenhum agendamento encontrado para os filtros informados.</td></tr>
                : lista.map(item => <tr key={item.id}>
                  <td className="whitespace-nowrap"><span className="agenda-hora block !text-lg">{horario.format(new Date(item.dataHora))}</span><span className="text-xs text-texto-suave">{dia.format(new Date(item.dataHora))}</span></td>
                  <td><span className="block font-semibold">{item.cliente.nome}</span><span className="text-[13px] text-texto-suave">{item.cliente.telefone || 'Telefone não informado'}</span></td>
                  <td>{item.servico.nome}</td>
                  <td>{item.barbeiro.nome}</td>
                  <td><StatusBadge status={item.status} /></td>
                  <td><Button variante="secundario" className="whitespace-nowrap" onClick={event => {
                    botaoDetalhes.current = event.currentTarget
                    setDetalhes(null)
                    setErroDetalhes('')
                    setCarregandoDetalhes(true)
                    setSelecionado(item.id)
                  }}>Ver detalhes</Button></td>
                </tr>)}</tbody>
            </table>
          </div>
        </>}
    </section>

    {selecionado && <Modal titulo="Detalhes do agendamento" onClose={() => setSelecionado(null)} returnFocus={botaoDetalhes.current}>
      <div aria-busy={carregandoDetalhes}>
        {carregandoDetalhes ? <p role="status" className="py-6 text-texto-suave">Carregando detalhes…</p>
          : erroDetalhes ? <Alert><p>{erroDetalhes}</p><Button variante="secundario" className="mt-2" onClick={() => setRecarregarDetalhes(atual => atual + 1)}>Tentar novamente</Button></Alert>
          : detalhes && <div className="space-y-5">
            <AgendamentoResumo agendamento={detalhes} />
            <dl className="space-y-3 text-sm">
              {[
                ['Cliente', detalhes.cliente.nome],
                ['Telefone do cliente', detalhes.cliente.telefone || 'Não informado'],
                ['E-mail do cliente', detalhes.cliente.email],
                ['Telefone do barbeiro', detalhes.barbeiro.telefone || 'Não informado'],
                ['E-mail do barbeiro', detalhes.barbeiro.email],
                ['Término do atendimento', dataHoraFormatada(detalhes.dataFim)],
                ['Descrição do serviço', detalhes.servico.descricao || 'Não informada'],
                ['Situação do serviço', detalhes.servico.ativo ? 'Ativo' : 'Inativo'],
                ['Observações', detalhes.observacoes || 'Nenhuma observação'],
                ['Código do agendamento', detalhes.id],
                ['Criado em', dataHoraFormatada(detalhes.createdAt)],
                ['Atualizado em', dataHoraFormatada(detalhes.updatedAt)],
              ].map(([rotulo, valor]) => <div key={rotulo} className="border-b border-borda pb-2">
                <dt className="text-texto-suave">{rotulo}</dt><dd className="mt-1 whitespace-pre-wrap break-words font-medium">{valor}</dd>
              </div>)}
            </dl>
            <div className="rounded-xl border border-borda bg-creme p-4 text-sm">
              <h3 className="section-title">Pagamento</h3>
              {detalhes.pagamento ? <dl className="mt-2 space-y-2">
                {[
                  ['Valor pago', moeda(detalhes.pagamento.valor)],
                  ['Forma de pagamento', formasPagamento[detalhes.pagamento.formaPagamento]],
                  ['Data do pagamento', dataHoraFormatada(detalhes.pagamento.dataPagamento)],
                  ['Registrado por', detalhes.pagamento.registradoPor.nome],
                  ['Código do pagamento', detalhes.pagamento.id],
                ].map(([rotulo, valor]) => <div key={rotulo}><dt className="text-slate-500">{rotulo}</dt><dd className="break-words">{valor}</dd></div>)}
              </dl> : <p className="mt-2 text-slate-500">Nenhum pagamento registrado.</p>}
            </div>
          </div>}
      </div>
      <Button variante="secundario" className="mt-6 w-full" onClick={() => setSelecionado(null)}>Fechar</Button>
    </Modal>}
  </div>
}
