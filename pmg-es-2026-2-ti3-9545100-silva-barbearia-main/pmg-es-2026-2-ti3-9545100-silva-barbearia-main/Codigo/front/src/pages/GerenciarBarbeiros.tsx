import { useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'

interface Barbeiro {
  id: string
  nome: string
  email: string
  telefone: string
}

interface FormularioBarbeiro {
  nome: string
  email: string
  telefone: string
  senha: string
}

const formularioInicial: FormularioBarbeiro = {
  nome: '',
  email: '',
  telefone: '',
  senha: '',
}

export function GerenciarBarbeiros() {
  const [barbeiros, setBarbeiros] = useState<Barbeiro[]>([])
  const [busca, setBusca] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')

  const [modalAberto, setModalAberto] = useState(false)
  const [editando, setEditando] = useState<Barbeiro | null>(null)
  const [formulario, setFormulario] =
    useState<FormularioBarbeiro>(formularioInicial)
  const [salvando, setSalvando] = useState(false)

  async function carregarBarbeiros() {
    try {
      setCarregando(true)
      setErro('')

      const dados = await api<Barbeiro[]>('/barbeiros')

      setBarbeiros(dados)
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : 'Não foi possível carregar os barbeiros.'
      )
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    carregarBarbeiros()
  }, [])

  const barbeirosFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase()

    if (!termo) return barbeiros

    return barbeiros.filter(
      (barbeiro) =>
        barbeiro.nome.toLowerCase().includes(termo) ||
        barbeiro.email.toLowerCase().includes(termo) ||
        barbeiro.telefone.toLowerCase().includes(termo)
    )
  }, [barbeiros, busca])

  function abrirCadastro() {
    setEditando(null)
    setFormulario(formularioInicial)
    setErro('')
    setModalAberto(true)
  }

  function abrirEdicao(barbeiro: Barbeiro) {
    setEditando(barbeiro)

    setFormulario({
      nome: barbeiro.nome,
      email: barbeiro.email,
      telefone: barbeiro.telefone,
      senha: '',
    })

    setErro('')
    setModalAberto(true)
  }

  function fecharModal() {
    if (salvando) return

    setModalAberto(false)
    setEditando(null)
    setFormulario(formularioInicial)
  }

  function atualizarCampo(
    campo: keyof FormularioBarbeiro,
    valor: string
  ) {
    setFormulario((atual) => ({
      ...atual,
      [campo]: valor,
    }))
  }

  async function salvarBarbeiro(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!formulario.nome.trim() || !formulario.email.trim() || !formulario.telefone.trim()) {
      setErro('Preencha nome, e-mail e telefone.')
      return
    }

    if (!editando && !formulario.senha.trim()) {
      setErro('Informe uma senha para o novo barbeiro.')
      return
    }

    try {
      setSalvando(true)
      setErro('')

      if (editando) {
        await api(`/barbeiros/${editando.id}`, {
          method: 'PUT',
          body: {
            nome: formulario.nome,
            email: formulario.email,
            telefone: formulario.telefone,
          },
        })
      } else {
        await api('/barbeiros', {
          method: 'POST',
          body: {
            nome: formulario.nome,
            email: formulario.email,
            telefone: formulario.telefone,
            senha: formulario.senha,
          },
        })
      }

      await carregarBarbeiros()
      fecharModal()
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar o barbeiro.'
      )
    } finally {
      setSalvando(false)
    }
  }

  async function excluirBarbeiro(barbeiro: Barbeiro) {
    const confirmar = window.confirm(
      `Deseja realmente excluir o barbeiro "${barbeiro.nome}"?`
    )

    if (!confirmar) return

    try {
      setErro('')

      await api(`/barbeiros/${barbeiro.id}`, {
        method: 'DELETE',
      })

      setBarbeiros((atual) =>
        atual.filter((item) => item.id !== barbeiro.id)
      )
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : 'Não foi possível excluir o barbeiro.'
      )
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 p-6 md:p-8">
      <div className="mx-auto max-w-7xl">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">

          {/* Cabeçalho */}
          <div className="mb-8 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="mb-1 text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">
                BARBEIROS
              </p>

              <h1 className="text-3xl font-bold tracking-tight text-slate-950 md:text-4xl">
                Gerenciar Barbeiros
              </h1>

              <p className="mt-2 text-base text-slate-500">
                Cadastre, consulte, edite e remova os barbeiros do sistema.
              </p>
              <p className="mt-2 text-sm text-slate-500">
                Barbeiros com histórico de agendamentos não podem ser excluídos.
                Para impedir novas reservas, remova seus horários de atendimento.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-xl text-slate-500">
                  ⌕
                </span>

                <input
                  type="text"
                  value={busca}
                  onChange={(event) => setBusca(event.target.value)}
                  placeholder="Buscar barbeiro..."
                  className="h-12 w-full rounded-xl border border-slate-300 bg-white pl-11 pr-4 text-sm outline-none transition focus:border-slate-500 focus:ring-2 focus:ring-slate-200 sm:w-72"
                />
              </div>

              <button
                type="button"
                onClick={abrirCadastro}
                className="h-12 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white transition hover:bg-slate-800"
              >
                <span className="mr-2 text-lg">+</span>
                Cadastrar barbeiro
              </button>
            </div>
          </div>

          {/* Erro */}
          {erro && (
            <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {erro}
            </div>
          )}

          {/* Tabela */}
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[800px] border-collapse">
              <thead>
                <tr className="bg-slate-100 text-left text-sm font-semibold text-slate-700">
                  <th className="px-5 py-4">Nome</th>
                  <th className="px-5 py-4">Telefone</th>
                  <th className="px-5 py-4">E-mail</th>
                  <th className="px-5 py-4">Ações</th>
                </tr>
              </thead>

              <tbody>
                {carregando ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-5 py-10 text-center text-sm text-slate-500"
                    >
                      Carregando barbeiros...
                    </td>
                  </tr>
                ) : barbeirosFiltrados.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-5 py-10 text-center text-sm text-slate-500"
                    >
                      Nenhum barbeiro encontrado.
                    </td>
                  </tr>
                ) : (
                  barbeirosFiltrados.map((barbeiro) => (
                    <tr
                      key={barbeiro.id}
                      className="border-t border-slate-200 text-sm"
                    >
                      <td className="px-5 py-5 font-semibold text-slate-900">
                        {barbeiro.nome}
                      </td>

                      <td className="px-5 py-5 text-slate-600">
                        {barbeiro.telefone}
                      </td>

                      <td className="px-5 py-5 text-slate-600">
                        {barbeiro.email}
                      </td>

                      <td className="px-5 py-5">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => abrirEdicao(barbeiro)}
                            className="rounded-lg bg-slate-100 px-4 py-2 font-medium text-slate-800 transition hover:bg-slate-200"
                          >
                            ✎ Editar
                          </button>

                          <button
                            type="button"
                            onClick={() => excluirBarbeiro(barbeiro)}
                            className="rounded-lg bg-red-50 px-4 py-2 font-medium text-red-600 transition hover:bg-red-100"
                          >
                            🗑 Excluir
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Rodapé */}
          {!carregando && (
            <div className="mt-5 text-sm text-slate-500">
              Mostrando {barbeirosFiltrados.length} de {barbeiros.length} barbeiros
            </div>
          )}
        </div>
      </div>

      {/* Modal */}
      {modalAberto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-6 flex items-start justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-950">
                  {editando ? 'Editar barbeiro' : 'Cadastrar barbeiro'}
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  {editando
                    ? 'Atualize os dados do barbeiro.'
                    : 'Preencha os dados para cadastrar um novo barbeiro.'}
                </p>
              </div>

              <button
                type="button"
                onClick={fecharModal}
                className="text-2xl text-slate-400 hover:text-slate-700"
              >
                ×
              </button>
            </div>

            <form onSubmit={salvarBarbeiro} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Nome
                </label>

                <input
                  type="text"
                  value={formulario.nome}
                  onChange={(event) =>
                    atualizarCampo('nome', event.target.value)
                  }
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
                  placeholder="Nome do barbeiro"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  E-mail
                </label>

                <input
                  type="email"
                  value={formulario.email}
                  onChange={(event) =>
                    atualizarCampo('email', event.target.value)
                  }
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
                  placeholder="email@silvabarbearia.com"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Telefone
                </label>

                <input
                  type="text"
                  value={formulario.telefone}
                  onChange={(event) =>
                    atualizarCampo('telefone', event.target.value)
                  }
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
                  placeholder="(31) 99999-9999"
                />
              </div>

              {!editando && (
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Senha
                  </label>

                  <input
                    type="password"
                    value={formulario.senha}
                    onChange={(event) =>
                      atualizarCampo('senha', event.target.value)
                    }
                    className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
                    placeholder="Senha do barbeiro"
                  />
                </div>
              )}

              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={fecharModal}
                  disabled={salvando}
                  className="rounded-xl border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  disabled={salvando}
                  className="rounded-xl bg-slate-950 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {salvando ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  )
}
