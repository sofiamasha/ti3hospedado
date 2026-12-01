import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, ApiError } from '../lib/api'
import type { Perfil } from '../lib/types'

export function MeusDados() {
  const navigate = useNavigate()
  const [form, setForm] = useState({
    nome: '',
    email: '',
    telefone: '',
  })

  const [erro, setErro] = useState<string | null>(null)
  const [sucesso, setSucesso] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    async function carregarPerfil() {
      try {
        const dados = await api<Perfil>('/perfil')

        setForm({
          nome: dados.nome,
          email: dados.email,
          telefone: dados.telefone ?? '',
        })
      } catch (err) {
        setErro(
          err instanceof ApiError
            ? err.message
            : 'Não foi possível carregar seus dados',
        )
      } finally {
        setCarregando(false)
      }
    }

    void carregarPerfil()
  }, [])

  function alterarCampo(campo: keyof typeof form) {
    return (event: ChangeEvent<HTMLInputElement>) => {
      setForm({
        ...form,
        [campo]: event.target.value,
      })
    }
  }

  function cancelar() {
    navigate('/')
  }

  async function salvar(event: FormEvent) {
    event.preventDefault()

    setErro(null)
    setSucesso(null)
    setSalvando(true)

    try {
      const dados = await api<Perfil>('/perfil', {
        method: 'PUT',
        body: {
          nome: form.nome,
          email: form.email,
          telefone: form.telefone,
        },
      })

      setForm({
        nome: dados.nome,
        email: dados.email,
        telefone: dados.telefone ?? '',
      })

      setSucesso('Dados atualizados com sucesso!')
    } catch (err) {
      setErro(
        err instanceof ApiError
          ? err.message
          : 'Não foi possível atualizar seus dados',
      )
    } finally {
      setSalvando(false)
    }
  }

  if (carregando) {
    return <p>Carregando seus dados...</p>
  }

  return (
    <div className="mx-auto max-w-lg py-10">
      <div className="mb-8 text-center">
        <h1 className="text-3xl font-bold text-slate-900">
          Meus Dados
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          Gerencie suas informações pessoais
        </p>
      </div>

      <form
        onSubmit={salvar}
        className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm"
      >
        {erro && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {erro}
          </div>
        )}

        {sucesso && (
          <div className="mb-4 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
            {sucesso}
          </div>
        )}

        <div className="space-y-5">
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-900">
              Nome
            </label>

            <input
              type="text"
              value={form.nome}
              onChange={alterarCampo('nome')}
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-slate-500"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-900">
              E-mail
            </label>

            <input
              type="email"
              value={form.email}
              onChange={alterarCampo('email')}
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-slate-500"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-900">
              Telefone
            </label>

            <input
              type="text"
              value={form.telefone}
              onChange={alterarCampo('telefone')}
              placeholder="(00) 00000-0000"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-slate-500"
            />
          </div>
        </div>

        <div className="mt-6 border-t border-slate-200 pt-6">
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={cancelar}
              className="rounded-lg border border-slate-300 px-4 py-2 font-medium text-slate-900 hover:bg-slate-50"
            >
              Cancelar
            </button>

            <button
              type="submit"
              disabled={salvando}
              className="rounded-lg bg-slate-900 px-4 py-2 font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {salvando ? 'Salvando...' : 'Salvar Alterações'}
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}
