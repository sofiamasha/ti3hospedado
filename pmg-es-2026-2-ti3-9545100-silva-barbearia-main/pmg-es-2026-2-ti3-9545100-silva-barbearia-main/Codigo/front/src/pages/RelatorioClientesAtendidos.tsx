import { useState, type FormEvent } from 'react'
import { api, ApiError } from '../lib/api'
import { Icon } from '../components/Icon'
import { Kpi, PageHeader } from '../components/ui'

interface ItemRelatorio {
  id: string
  cliente: string
  servico: string
  barbeiro: string
  dataAtendimento: string
  valorPago: number
}

interface RelatorioResponse {
  itens: ItemRelatorio[]
  totalAtendimentos: number
  valorTotal: number
}

export function RelatorioClientesAtendidos() {
  const [dataInicial, setDataInicial] = useState('')
  const [dataFinal, setDataFinal] = useState('')
  const [relatorio, setRelatorio] = useState<RelatorioResponse | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState('')

  async function buscar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!dataInicial || !dataFinal) {
      setErro('Informe a data inicial e a data final.')
      return
    }

    try {
      setCarregando(true)
      setErro('')

      const dados = await api<RelatorioResponse>(
        `/relatorios/clientes-atendidos?dataInicial=${dataInicial}&dataFinal=${dataFinal}`,
      )

      setRelatorio(dados)
    } catch (error) {
      setErro(
        error instanceof ApiError
          ? error.message
          : 'Não foi possível gerar o relatório.',
      )
    } finally {
      setCarregando(false)
    }
  }

  function formatarData(data: string) {
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(data))
  }

  function formatarValor(valor: number) {
    return valor.toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    })
  }

  // Derivados apenas para exibição a partir dos itens retornados.
  const clientesUnicos = relatorio ? new Set(relatorio.itens.map(item => item.cliente)).size : 0
  const ticketMedio = relatorio && relatorio.totalAtendimentos ? relatorio.valorTotal / relatorio.totalAtendimentos : 0
  const porBarbeiro = relatorio
    ? Object.entries(relatorio.itens.reduce<Record<string, number>>((acc, item) => {
      acc[item.barbeiro] = (acc[item.barbeiro] ?? 0) + item.valorPago
      return acc
    }, {})).sort((x, y) => y[1] - x[1])
    : []
  const maiorBarbeiro = Math.max(...porBarbeiro.map(([, valor]) => valor), 0)

  return (
    <div>
      <PageHeader
        subtitulo="Relatórios"
        titulo="Relatório de Clientes Atendidos"
        descricao="Consulte os atendimentos realizados e gere um relatório dos clientes atendidos."
      />

      <form onSubmit={buscar} className="card mb-6" aria-labelledby="titulo-filtros-relatorio">
        <h2 id="titulo-filtros-relatorio" className="section-title mb-4">Filtros do Relatório</h2>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[repeat(2,minmax(0,1fr))_auto] lg:items-end">
          <div>
            <label htmlFor="relatorio-data-inicial" className="field-label">
              Data Inicial <span className="text-bordo" aria-hidden="true">*</span>
            </label>
            <input
              id="relatorio-data-inicial"
              type="date"
              value={dataInicial}
              onChange={(event) => setDataInicial(event.target.value)}
              className="input"
            />
          </div>

          <div>
            <label htmlFor="relatorio-data-final" className="field-label">
              Data Final <span className="text-bordo" aria-hidden="true">*</span>
            </label>
            <input
              id="relatorio-data-final"
              type="date"
              value={dataFinal}
              onChange={(event) => setDataFinal(event.target.value)}
              className="input"
            />
          </div>

          <button type="submit" disabled={carregando} className="btn btn--primario sm:col-span-2 lg:col-span-1">
            <Icon nome="busca" />{carregando ? 'Buscando...' : 'Buscar'}
          </button>
        </div>
      </form>

      {erro && <div className="alert mb-6">{erro}</div>}

      {relatorio && (
        <dl className="kpi-grid mb-6">
          <Kpi icone="usuarios" rotulo="Atendimentos" valor={relatorio.totalAtendimentos} legenda="Total de atendimentos no período" />
          <Kpi icone="dinheiro" rotulo="Valor total" valor={formatarValor(relatorio.valorTotal)} legenda="Valor total no período" />
          <Kpi icone="recibo" rotulo="Ticket médio" valor={formatarValor(ticketMedio)} />
          <Kpi icone="usuario" rotulo="Clientes distintos" valor={clientesUnicos} />
        </dl>
      )}

      <div className={relatorio && porBarbeiro.length > 0 ? 'grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]' : ''}>
        <section aria-labelledby="titulo-clientes-atendidos" className="min-w-0">
          <h2 id="titulo-clientes-atendidos" className="section-title mb-3">Clientes Atendidos</h2>

          {!relatorio ? (
            <p className="empty-state">
              Informe o período e clique em Buscar para gerar o relatório.
            </p>
          ) : relatorio.itens.length === 0 ? (
            <p className="empty-state">
              Nenhum atendimento pago encontrado no período informado.
            </p>
          ) : (
            <div className="table-wrap">
              <table className="data-table min-w-[760px]">
                <thead>
                  <tr>
                    <th scope="col">Cliente</th>
                    <th scope="col">Serviço</th>
                    <th scope="col">Barbeiro</th>
                    <th scope="col">Data do Atendimento</th>
                    <th scope="col" className="num">Valor Pago</th>
                  </tr>
                </thead>

                <tbody>
                  {relatorio.itens.map((item) => (
                    <tr key={item.id}>
                      <td className="font-semibold">{item.cliente}</td>
                      <td className="text-texto-suave">{item.servico}</td>
                      <td className="text-texto-suave">{item.barbeiro}</td>
                      <td className="whitespace-nowrap text-texto-suave">{formatarData(item.dataAtendimento)}</td>
                      <td className="num font-medium">{formatarValor(item.valorPago)}</td>
                    </tr>
                  ))}
                </tbody>

                <tfoot>
                  <tr>
                    <th scope="row" colSpan={4} className="text-left">Total</th>
                    <td className="num">{formatarValor(relatorio.valorTotal)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>

        {relatorio && porBarbeiro.length > 0 && (
          <section aria-labelledby="titulo-por-barbeiro" className="card h-fit">
            <h2 id="titulo-por-barbeiro" className="section-title mb-5">Valor por barbeiro</h2>
            <ul className="bar-chart">
              {porBarbeiro.map(([barbeiro, valor]) => (
                <li key={barbeiro} className="bar-chart__item">
                  <span className="bar-chart__rotulo">{barbeiro}</span>
                  <span className="bar-chart__valor">{formatarValor(valor)}</span>
                  <span className="bar-chart__trilho" aria-hidden="true">
                    <span className="bar-chart__barra block" style={{ width: `${maiorBarbeiro ? (valor / maiorBarbeiro) * 100 : 0}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  )
}
