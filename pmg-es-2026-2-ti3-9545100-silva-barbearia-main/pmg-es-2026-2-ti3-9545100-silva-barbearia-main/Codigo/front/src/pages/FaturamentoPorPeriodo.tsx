import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { api, ApiError } from '../lib/api'
import { Icon } from '../components/Icon'
import { Kpi, PageHeader } from '../components/ui'

type FormaPagamento = 'PIX' | 'DINHEIRO' | 'CARTAO_CREDITO' | 'CARTAO_DEBITO'

const rotulosFormaPagamento: Record<FormaPagamento, string> = {
  PIX: 'Pix',
  DINHEIRO: 'Dinheiro',
  CARTAO_CREDITO: 'Cartão de crédito',
  CARTAO_DEBITO: 'Cartão de débito',
}

interface RelatorioFaturamento {
  dataInicial: string
  dataFinal: string
  faturamentoTotal: string
  quantidadeServicosPagos: number
  ticketMedio: string
  servicos: {
    servicoId: string
    servico: string
    quantidade: number
    faturamento: string
    formasPagamento: FormaPagamento[]
  }[]
}

function formatarData(data: string) {
  return data.split('-').reverse().join('/')
}

function formatarValor(valor: string) {
  return Number(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function Resultado({ relatorio }: { relatorio: RelatorioFaturamento }) {
  const tituloGrafico = useId()
  // Derivados apenas para exibição a partir do que a API já retorna.
  const porFaturamento = [...relatorio.servicos].sort((x, y) => Number(y.faturamento) - Number(x.faturamento))
  const maiorFaturamento = Math.max(...relatorio.servicos.map(item => Number(item.faturamento)), 0)
  const maisVendido = relatorio.servicos.reduce<RelatorioFaturamento['servicos'][number] | null>(
    (melhor, item) => !melhor || item.quantidade > melhor.quantidade ? item : melhor, null)

  return (
    <>
      <p className="mb-4 text-sm text-texto-suave">
        Período: <span className="font-semibold text-texto">{formatarData(relatorio.dataInicial)} a {formatarData(relatorio.dataFinal)}</span>
      </p>

      <dl className="kpi-grid mb-6 print:grid-cols-4">
        <Kpi icone="dinheiro" rotulo="Faturamento total" valor={formatarValor(relatorio.faturamentoTotal)} />
        <Kpi icone="tesoura" rotulo="Serviços pagos" valor={relatorio.quantidadeServicosPagos.toLocaleString('pt-BR')} />
        <Kpi icone="recibo" rotulo="Ticket médio" valor={formatarValor(relatorio.ticketMedio)} />
        <Kpi icone="estrela" rotulo="Mais vendido" valor={<span className="block text-xl leading-tight sm:text-2xl">{maisVendido?.servico ?? '—'}</span>}
          legenda={maisVendido ? `${maisVendido.quantidade.toLocaleString('pt-BR')} ${maisVendido.quantidade === 1 ? 'venda' : 'vendas'}` : undefined} />
      </dl>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {porFaturamento.length > 0 && (
          <section aria-labelledby={tituloGrafico} className="card break-inside-avoid">
            <h2 id={tituloGrafico} className="section-title mb-5">Faturamento por serviço</h2>
            <ul className="bar-chart">
              {porFaturamento.map(item => (
                <li key={item.servicoId} className="bar-chart__item">
                  <span className="bar-chart__rotulo">{item.servico}</span>
                  <span className="bar-chart__valor">{formatarValor(item.faturamento)}</span>
                  <span className="bar-chart__trilho" aria-hidden="true">
                    <span className="bar-chart__barra block" style={{ width: `${maiorFaturamento ? (Number(item.faturamento) / maiorFaturamento) * 100 : 0}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="table-wrap print:overflow-visible">
          <table className="data-table min-w-[620px] print:min-w-0">
            <caption className="sr-only">Faturamento por serviço no período consultado</caption>
            <thead>
              <tr>
                <th scope="col">Serviço</th>
                <th scope="col">Formas de pagamento</th>
                <th scope="col" className="num">Quantidade</th>
                <th scope="col" className="num">Faturamento</th>
              </tr>
            </thead>
            <tbody>
              {relatorio.servicos.map(item => (
                <tr key={item.servicoId} className="break-inside-avoid">
                  <th scope="row" className="text-left font-semibold">{item.servico}</th>
                  <td className="text-texto-suave">
                    {item.formasPagamento.map(forma => rotulosFormaPagamento[forma]).join(', ')}
                  </td>
                  <td className="num text-texto-suave">{item.quantidade.toLocaleString('pt-BR')}</td>
                  <td className="num font-medium">{formatarValor(item.faturamento)}</td>
                </tr>
              ))}
              {relatorio.servicos.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-texto-suave">
                    Nenhum pagamento encontrado no período informado.
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr className="break-inside-avoid">
                <th scope="row" colSpan={2} className="text-left">Total</th>
                <td className="num">{relatorio.quantidadeServicosPagos.toLocaleString('pt-BR')}</td>
                <td className="num">{formatarValor(relatorio.faturamentoTotal)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </>
  )
}

export function FaturamentoPorPeriodo() {
  const [dataInicial, setDataInicial] = useState('')
  const [dataFinal, setDataFinal] = useState('')
  const [relatorio, setRelatorio] = useState<RelatorioFaturamento | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState('')
  const requisicao = useRef<AbortController | null>(null)

  useEffect(() => () => requisicao.current?.abort(), [])

  async function buscar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!dataInicial || !dataFinal) {
      setErro('Informe a data inicial e a data final.')
      return
    }
    if (dataInicial > dataFinal) {
      setErro('A data inicial deve ser anterior ou igual à data final.')
      return
    }

    requisicao.current?.abort()
    const controller = new AbortController()
    requisicao.current = controller
    setCarregando(true)
    setErro('')

    try {
      const parametros = new URLSearchParams({ dataInicial, dataFinal })
      const dados = await api<RelatorioFaturamento>(`/relatorios/faturamento?${parametros}`, {
        signal: controller.signal,
      })
      if (!controller.signal.aborted) setRelatorio(dados)
    } catch (error) {
      if (!controller.signal.aborted) {
        setErro(error instanceof ApiError ? error.message : 'Não foi possível gerar o relatório.')
      }
    } finally {
      if (!controller.signal.aborted) setCarregando(false)
    }
  }

  function limpar() {
    requisicao.current?.abort()
    setDataInicial('')
    setDataFinal('')
    setRelatorio(null)
    setErro('')
    setCarregando(false)
  }

  return (
    <section lang="pt-BR" aria-labelledby="titulo-faturamento">
      <PageHeader
        tituloId="titulo-faturamento"
        subtitulo="Relatórios"
        titulo="Faturamento"
        descricao="Selecione as datas para gerar o relatório dos valores recebidos."
        acoes={
          <button type="button" disabled={!relatorio || carregando} onClick={() => window.print()} className="btn btn--secundario">
            <Icon nome="impressora" />Exportar PDF
          </button>
        }
      />

      <form onSubmit={buscar} className="card mb-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[repeat(2,minmax(0,1fr))_auto_auto] lg:items-start">
          <div>
            <label htmlFor="faturamento-data-inicial" className="field-label">
              Data inicial <span className="text-bordo" aria-hidden="true">*</span>
            </label>
            <input
              id="faturamento-data-inicial"
              type="date"
              lang="pt-BR"
              required
              min="0001-01-01"
              max={dataFinal || '9999-12-31'}
              value={dataInicial}
              onChange={event => setDataInicial(event.target.value)}
              aria-describedby="faturamento-data-inicial-formato"
              className="input"
            />
            <p id="faturamento-data-inicial-formato" className="field-hint">
              {dataInicial ? formatarData(dataInicial) : 'DD/MM/AAAA'}
            </p>
          </div>
          <div>
            <label htmlFor="faturamento-data-final" className="field-label">
              Data final <span className="text-bordo" aria-hidden="true">*</span>
            </label>
            <input
              id="faturamento-data-final"
              type="date"
              lang="pt-BR"
              required
              min={dataInicial || '0001-01-01'}
              max="9999-12-31"
              value={dataFinal}
              onChange={event => setDataFinal(event.target.value)}
              aria-describedby="faturamento-data-final-formato"
              className="input"
            />
            <p id="faturamento-data-final-formato" className="field-hint">
              {dataFinal ? formatarData(dataFinal) : 'DD/MM/AAAA'}
            </p>
          </div>
          <button type="button" onClick={limpar} className="btn btn--secundario lg:mt-[25px]">
            Limpar filtros
          </button>
          <button type="submit" disabled={carregando} className="btn btn--primario lg:mt-[25px]">
            <Icon nome="grafico" />{carregando ? 'Gerando...' : 'Gerar relatório'}
          </button>
        </div>
      </form>

      {erro && <p role="alert" className="alert mb-6">{erro}</p>}

      <div aria-live="polite" aria-busy={carregando}>
        {relatorio ? <Resultado relatorio={relatorio} /> : (
          <p className="empty-state">Informe o período e clique em Gerar relatório.</p>
        )}
      </div>

      {relatorio && createPortal(
        <div id="faturamento-impressao" lang="pt-BR" className="hidden print:block">
          <style>{`
            @media print {
              body:has(#faturamento-impressao) > :not(#faturamento-impressao) {
                display: none !important;
              }
              #faturamento-impressao {
                display: block !important;
                color: #1A1714;
                background: white;
                font-family: var(--fonte-texto);
              }
            }
          `}</style>
          <Resultado relatorio={relatorio} />
        </div>,
        document.body,
      )}
    </section>
  )
}
