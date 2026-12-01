  import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import type { Servico } from '../lib/types'
import { Card } from '../components/ui'

export function Catalogo() {
  const [servicos, setServicos] = useState<Servico[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    api<Servico[]>('/servicos')
      .then(setServicos)
      .catch(() => setErro('Não foi possível carregar os serviços'))
      .finally(() => setCarregando(false))
  }, [])

  if (carregando) {
    return <p className="text-sm text-slate-500">Carregando serviços…</p>
  }

  if (erro) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
        {erro}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Catálogo de Serviços</h1>
        <p className="mt-1 text-sm text-slate-500">
          Confira os serviços oferecidos pela Silva Barbearia
        </p>
      </div>

      {servicos.length === 0 ? (
        <p className="text-sm text-slate-500">Nenhum serviço disponível no momento.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {servicos.map((s) => (
            <Card key={s.id}>
              <h2 className="text-lg font-semibold text-slate-900">{s.nome}</h2>
              {s.descricao && (
                <p className="mt-1 text-sm text-slate-500">{s.descricao}</p>
              )}
              <div className="mt-3 flex items-center gap-3 text-sm">
                <span className="font-medium text-slate-900">
                  R$ {s.preco.toFixed(2)}
                </span>
                <span className="text-slate-400">·</span>
                <span className="text-slate-600">{s.duracao} min</span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
