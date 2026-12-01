import { useEffect, useId, useState } from 'react'
import { api } from '../lib/api'
import { mensagemErro } from '../lib/agendamento'
import type { ClienteResumo } from '../lib/types'

interface ClienteAutocompleteProps {
  cliente: ClienteResumo | null
  disabled?: boolean
  onChange: (cliente: ClienteResumo | null) => void
}

export function ClienteAutocomplete({ cliente, disabled, onChange }: ClienteAutocompleteProps) {
  const inputId = useId()
  const listaId = useId()
  const [busca, setBusca] = useState('')
  const [resultados, setResultados] = useState<ClienteResumo[]>([])
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState('')
  const textoSelecionado = cliente ? `${cliente.nome} — ${cliente.telefone || 'Sem telefone'}` : ''

  useEffect(() => {
    if (cliente && busca === textoSelecionado) {
      setResultados([])
      return
    }
    const termo = busca.trim()
    if (termo.length < 2) {
      setResultados([])
      setCarregando(false)
      setErro('')
      return
    }

    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setCarregando(true)
      setErro('')
      api<ClienteResumo[]>(`/clientes?busca=${encodeURIComponent(termo)}`, { signal: controller.signal })
        .then(lista => { if (!controller.signal.aborted) setResultados(lista) })
        .catch(error => { if (!controller.signal.aborted) setErro(mensagemErro(error)) })
        .finally(() => { if (!controller.signal.aborted) setCarregando(false) })
    }, 250)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [busca, cliente, textoSelecionado])

  function atualizar(valor: string) {
    setBusca(valor)
    if (cliente) onChange(null)
  }

  function selecionar(item: ClienteResumo) {
    onChange(item)
    setBusca(`${item.nome} — ${item.telefone || 'Sem telefone'}`)
    setResultados([])
    setErro('')
  }

  const aberto = !cliente && (carregando || !!erro || busca.trim().length >= 2)

  return <div className="relative">
    <label htmlFor={inputId} className="mb-1 block text-sm font-medium text-slate-700">
      Buscar cliente por telefone ou nome
    </label>
    <input
      id={inputId}
      type="search"
      className="appointment-control"
      value={busca}
      disabled={disabled}
      required={!cliente}
      autoComplete="off"
      placeholder="Digite ao menos 2 caracteres"
      aria-autocomplete="list"
      aria-controls={listaId}
      aria-expanded={aberto}
      onChange={event => atualizar(event.target.value)}
    />
    {aberto && <div id={listaId} role="listbox" aria-label="Clientes encontrados" className="absolute z-20 mt-2 max-h-64 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg">{/* taste-skill-ignore: menu flutuante */}
      {carregando ? <p role="status" className="px-3 py-3 text-sm text-slate-500">Buscando clientes…</p>
        : erro ? <p role="alert" className="px-3 py-3 text-sm text-red-700">{erro}</p>
        : resultados.length === 0 ? <p className="px-3 py-3 text-sm text-slate-500">Nenhum cliente encontrado.</p>
        : resultados.map(item => <button key={item.id} type="button" role="option" aria-selected="false"
          className="flex min-h-11 w-full items-center justify-between gap-4 rounded-md px-3 py-2 text-left text-sm hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-sky-600"
          onClick={() => selecionar(item)}>
          <span className="font-medium text-slate-900">{item.nome}</span>
          <span className="text-slate-500">{item.telefone || 'Sem telefone'}</span>
        </button>)}
    </div>}
  </div>
}
