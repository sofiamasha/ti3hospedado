
import { useCallback, useEffect, useState } from 'react'
import { api, ApiError } from '../lib/api'

type FormaPagamento =
  | 'PIX'
  | 'DINHEIRO'
  | 'CARTAO_CREDITO'
  | 'CARTAO_DEBITO'

interface AgendamentoPagamento {
  id: string
  cliente: { id: string; nome: string }
  barbeiro: { id: string; nome: string }
  servico: { id: string; nome: string }
  dataHora: string
  dataFim: string
  valor: number
}

interface PagamentoHistorico {
  id: string
  cliente: string
  barbeiro: string
  servico: string
  valor: number
  formaPagamento: FormaPagamento
  dataPagamento: string
}

const formas: { value: FormaPagamento; label: string }[] = [
  { value: 'PIX', label: 'Pix' },
  { value: 'DINHEIRO', label: 'Dinheiro' },
  { value: 'CARTAO_CREDITO', label: 'Cartão de crédito' },
  { value: 'CARTAO_DEBITO', label: 'Cartão de débito' },
]

const nomeForma = (forma: FormaPagamento) =>
  formas.find((f) => f.value === forma)?.label ?? forma

const moeda = (valor: number) =>
  valor.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  })

const dataHora = (valor: string) =>
  new Date(valor).toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  })

export function RegistrarPagamento() {
  const [lista, setLista] = useState<AgendamentoPagamento[]>([])
  const [historico, setHistorico] = useState<PagamentoHistorico[]>([])
  const [selecionado, setSelecionado] = useState('')
  const [forma, setForma] = useState<FormaPagamento>('PIX')
  const [carregando, setCarregando] = useState(true)
  const [carregandoHistorico, setCarregandoHistorico] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const [erroHistorico, setErroHistorico] = useState('')
  const [sucesso, setSucesso] = useState('')

  const carregarDisponiveis = useCallback(async () => {
    setCarregando(true)

    try {
      const dados = await api<AgendamentoPagamento[]>(
        '/pagamentos/disponiveis',
      )

      setLista(dados)
      setSelecionado((atual) =>
        dados.some((a) => a.id === atual) ? atual : '',
      )
      setErro('')
    } catch (err) {
      setErro(
        err instanceof ApiError
          ? err.message
          : 'Não foi possível carregar os atendimentos.',
      )
    } finally {
      setCarregando(false)
    }
  }, [])

  const carregarHistorico = useCallback(async () => {
    setCarregandoHistorico(true)

    try {
      const dados = await api<PagamentoHistorico[]>(
        '/pagamentos/historico',
      )

      setHistorico(dados)
      setErroHistorico('')
    } catch (err) {
      setErroHistorico(
        err instanceof ApiError
          ? err.message
          : 'Não foi possível carregar o histórico de pagamentos.',
      )
    } finally {
      setCarregandoHistorico(false)
    }
  }, [])

  const atualizarPagina = useCallback(async () => {
    await Promise.all([
      carregarDisponiveis(),
      carregarHistorico(),
    ])
  }, [carregarDisponiveis, carregarHistorico])

  useEffect(() => {
    void atualizarPagina()
  }, [atualizarPagina])

  const agendamento = lista.find((a) => a.id === selecionado)

  async function registrar() {
    if (!agendamento || salvando) return

    setErro('')
    setSucesso('')
    setSalvando(true)

    try {
      await api('/pagamentos', {
        method: 'POST',
        body: {
          agendamentoId: agendamento.id,
          formaPagamento: forma,
        },
      })

      setSucesso(
        `Pagamento de ${moeda(agendamento.valor)} registrado com sucesso!`,
      )

      await atualizarPagina()
    } catch (err) {
      setErro(
        err instanceof ApiError
          ? err.message
          : 'Não foi possível registrar o pagamento.',
      )
    } finally {
      setSalvando(false)
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header>
        <p className="text-sm font-semibold uppercase tracking-wide text-sky-700">
          Pagamentos
        </p>

        <h1 className="mt-1 text-3xl font-bold text-slate-900">
          Registrar Pagamento
        </h1>

        <p className="mt-2 text-sm text-slate-500">
          Registre atendimentos concluídos e consulte os pagamentos anteriores.
        </p>
      </header>

      {erro && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {erro}
        </div>
      )}

      {sucesso && (
        <div
          role="status"
          className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700"
        >
          {sucesso}
        </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-semibold text-slate-900">
          Atendimentos aguardando pagamento
        </h2>

        {carregando ? (
          <p className="mt-4 text-sm text-slate-500">
            Carregando atendimentos...
          </p>
        ) : lista.length === 0 ? (
          <p className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
            Não há atendimentos concluídos aguardando pagamento.
          </p>
        ) : (
          <div className="mt-5 space-y-5">
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-700">
                Selecione o atendimento
              </span>

              <select
                value={selecionado}
                onChange={(e) => setSelecionado(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3"
              >
                <option value="">Escolha um atendimento</option>

                {lista.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.cliente.nome} — {a.servico.nome} —{' '}
                    {dataHora(a.dataHora)}
                  </option>
                ))}
              </select>
            </label>

            {agendamento && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <dl className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <dt className="text-sm text-slate-500">Cliente</dt>
                    <dd className="font-medium text-slate-900">
                      {agendamento.cliente.nome}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-sm text-slate-500">Serviço</dt>
                    <dd className="font-medium text-slate-900">
                      {agendamento.servico.nome}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-sm text-slate-500">Barbeiro</dt>
                    <dd className="font-medium text-slate-900">
                      {agendamento.barbeiro.nome}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-sm text-slate-500">
                      Data e horário
                    </dt>
                    <dd className="font-medium text-slate-900">
                      {dataHora(agendamento.dataHora)}
                    </dd>
                  </div>
                </dl>

                <div className="mt-4 border-t border-slate-200 pt-4">
                  <p className="text-sm text-slate-500">
                    Valor do pagamento
                  </p>
                  <p className="text-2xl font-bold text-slate-900">
                    {moeda(agendamento.valor)}
                  </p>
                </div>
              </div>
            )}

            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-700">
                Forma de pagamento
              </span>

              <select
                value={forma}
                onChange={(e) =>
                  setForma(e.target.value as FormaPagamento)
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3"
              >
                {formas.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={!agendamento || salvando}
                onClick={() => void registrar()}
                className="rounded-lg bg-slate-900 px-5 py-3 font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {salvando ? 'Registrando...' : 'Registrar pagamento'}
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">
              Histórico de pagamentos
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Pagamentos já registrados no sistema.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void carregarHistorico()}
            disabled={carregandoHistorico}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {carregandoHistorico ? 'Atualizando...' : 'Atualizar histórico'}
          </button>
        </div>

        {erroHistorico && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            {erroHistorico}
          </div>
        )}

        {carregandoHistorico ? (
          <p className="mt-5 text-sm text-slate-500">
            Carregando histórico...
          </p>
        ) : historico.length === 0 ? (
          <p className="mt-5 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
            Nenhum pagamento registrado até o momento.
          </p>
        ) : (
          <>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg bg-slate-50 p-4">
                <p className="text-sm text-slate-500">
                  Total de pagamentos
                </p>
                <p className="mt-1 text-xl font-bold text-slate-900">
                  {historico.length}
                </p>
              </div>

              <div className="rounded-lg bg-slate-50 p-4">
                <p className="text-sm text-slate-500">
                  Total registrado
                </p>
                <p className="mt-1 text-xl font-bold text-slate-900">
                  {moeda(
                    historico.reduce((total, p) => total + p.valor, 0),
                  )}
                </p>
              </div>
            </div>

            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="px-3 py-3 font-medium">Cliente</th>
                    <th className="px-3 py-3 font-medium">Serviço</th>
                    <th className="px-3 py-3 font-medium">Barbeiro</th>
                    <th className="px-3 py-3 font-medium">Valor</th>
                    <th className="px-3 py-3 font-medium">Forma</th>
                    <th className="px-3 py-3 font-medium">Data do pagamento</th>
                  </tr>
                </thead>

                <tbody>
                  {historico.map((p) => (
                    <tr
                      key={p.id}
                      className="border-b border-slate-100 last:border-0"
                    >
                      <td className="px-3 py-4 font-medium text-slate-900">
                        {p.cliente}
                      </td>
                      <td className="px-3 py-4 text-slate-600">
                        {p.servico}
                      </td>
                      <td className="px-3 py-4 text-slate-600">
                        {p.barbeiro}
                      </td>
                      <td className="px-3 py-4 font-semibold text-slate-900">
                        {moeda(p.valor)}
                      </td>
                      <td className="px-3 py-4 text-slate-600">
                        {nomeForma(p.formaPagamento)}
                      </td>
                      <td className="px-3 py-4 text-slate-600">
                        {dataHora(p.dataPagamento)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
