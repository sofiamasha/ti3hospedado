import { useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'

interface Cliente {
  id: string
  nome: string
  email: string
  telefone: string | null
}

interface FormularioCliente {
  nome: string
  email: string
  telefone: string
  senha: string
}

const formularioInicial: FormularioCliente = {
  nome: '',
  email: '',
  telefone: '',
  senha: '',
}

export function GerenciarClientes() {
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [busca, setBusca] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')

  const [modalAberto, setModalAberto] = useState(false)
  const [editando, setEditando] = useState<Cliente | null>(null)
  const [formulario, setFormulario] =
    useState<FormularioCliente>(formularioInicial)
  const [salvando, setSalvando] = useState(false)

  async function carregarClientes() {
    try {
      setCarregando(true)
      setErro('')

      const dados = await api<Cliente[]>('/clientes/gerenciar')
      setClientes(dados)
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : 'Não foi possível carregar os clientes.'
      )
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    void carregarClientes()
  }, [])

  const clientesFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase()

    if (!termo) return clientes

    return clientes.filter(
      (cliente) =>
        cliente.nome.toLowerCase().includes(termo) ||
        cliente.telefone?.toLowerCase().includes(termo)
    )
  }, [clientes, busca])

  function abrirCadastro() {
    setEditando(null)
    setFormulario(formularioInicial)
    setErro('')
    setModalAberto(true)
  }

  function abrirEdicao(cliente: Cliente) {
    setEditando(cliente)

    setFormulario({
      nome: cliente.nome,
      email: cliente.email,
      telefone: cliente.telefone ?? '',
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
    campo: keyof FormularioCliente,
    valor: string
  ) {
    setFormulario((atual) => ({
      ...atual,
      [campo]: valor,
    }))
  }

  async function salvarCliente(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (
      !formulario.nome.trim() ||
      !formulario.email.trim() ||
      !formulario.telefone.trim()
    ) {
      setErro('Preencha nome, e-mail e telefone.')
      return
    }

    try {
      setSalvando(true)
      setErro('')

      if (editando) {
        await api(`/clientes/${editando.id}`, {
          method: 'PUT',
          body: {
            nome: formulario.nome,
            email: formulario.email,
            telefone: formulario.telefone,
            ...(formulario.senha.trim()
              ? { senha: formulario.senha }
              : {}),
          },
        })
      } else {
        await api('/clientes', {
          method: 'POST',
          body: {
            nome: formulario.nome,
            email: formulario.email,
            telefone: formulario.telefone,
            ...(formulario.senha.trim()
              ? { senha: formulario.senha }
              : {}),
          },
        })
      }

      await carregarClientes()
      fecharModal()
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar o cliente.'
      )
    } finally {
      setSalvando(false)
    }
  }

  async function excluirCliente(cliente: Cliente) {
    const confirmar = window.confirm(
      `Deseja realmente excluir o cliente "${cliente.nome}"?`
    )

    if (!confirmar) return

    try {
      setErro('')

      await api(`/clientes/${cliente.id}`, {
        method: 'DELETE',
      })

      setClientes((atual) =>
        atual.filter((item) => item.id !== cliente.id)
      )
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : 'Não foi possível excluir o cliente.'
      )
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 p-6 md:p-8">
      <div className="mx-auto max-w-7xl">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
          <div className="mb-8 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="mb-1 text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">
                CLIENTES
              </p>

              <h1 className="text-3xl font-bold tracking-tight text-slate-950 md:text-4xl">
                Gerenciamento de Clientes
              </h1>

              <p className="mt-2 text-base text-slate-500">
                Consulte, cadastre e gerencie os clientes da barbearia.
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
                  placeholder="Buscar por nome ou telefone..."
                  className="h-12 w-full rounded-xl border border-slate-300 bg-white pl-11 pr-4 text-sm outline-none transition focus:border-slate-500 focus:ring-2 focus:ring-slate-200 sm:w-72"
                />
              </div>

              <button
                type="button"
                onClick={abrirCadastro}
                className="h-12 min-w-[150px] whitespace-nowrap rounded-xl bg-slate-950 px-6 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 hover:shadow-md"
              >
                <span className="mr-2 text-lg">+</span>
                Novo Cliente
              </button>
            </div>
          </div>

          {erro && (
            <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {erro}
            </div>
          )}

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
                      Carregando clientes...
                    </td>
                  </tr>
                ) : clientesFiltrados.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-5 py-10 text-center text-sm text-slate-500"
                    >
                      Nenhum cliente encontrado.
                    </td>
                  </tr>
                ) : (
                  clientesFiltrados.map((cliente) => (
                    <tr
                      key={cliente.id}
                      className="border-t border-slate-200 text-sm"
                    >
                      <td className="px-5 py-5 font-semibold text-slate-900">
                        {cliente.nome}
                      </td>

                      <td className="px-5 py-5 text-slate-600">
                        {cliente.telefone ?? 'Não informado'}
                      </td>

                      <td className="px-5 py-5 text-slate-600">
                        {cliente.email}
                      </td>

                      <td className="px-5 py-5">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => abrirEdicao(cliente)}
                            className="rounded-lg bg-slate-100 px-4 py-2 font-medium text-slate-800 transition hover:bg-slate-200"
                          >
                            ✎ Editar
                          </button>

                          <button
                            type="button"
                            onClick={() => excluirCliente(cliente)}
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

          {!carregando && (
            <div className="mt-5 text-sm text-slate-500">
              Mostrando {clientesFiltrados.length} de {clientes.length} clientes
            </div>
          )}
        </div>
      </div>

      {modalAberto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-6 flex items-start justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-950">
                  {editando ? 'Editar Cliente' : 'Cadastrar Cliente'}
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  {editando
                    ? 'Atualize os dados do cliente.'
                    : 'Preencha os dados do cliente para cadastrar no sistema.'}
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

            <form onSubmit={salvarCliente} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Nome Completo
                </label>

                <input
                  type="text"
                  value={formulario.nome}
                  onChange={(event) =>
                    atualizarCampo('nome', event.target.value)
                  }
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
                  placeholder="Digite o nome completo"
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
                  placeholder="(00) 00000-0000"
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
                  placeholder="Digite o e-mail do cliente"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Senha (opcional)
                </label>

                <input
                  type="password"
                  value={formulario.senha}
                  onChange={(event) =>
                    atualizarCampo('senha', event.target.value)
                  }
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
                  placeholder={
                    editando
                      ? 'Deixe vazio para manter a senha atual'
                      : 'Digite uma senha, se desejar'
                  }
                />
              </div>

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