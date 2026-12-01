import { useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'

type DiaSemana =
  | 'SEGUNDA'
  | 'TERCA'
  | 'QUARTA'
  | 'QUINTA'
  | 'SEXTA'
  | 'SABADO'
  | 'DOMINGO'

interface Barbeiro {
  id: string
  nome: string
  email: string
  telefone: string
}

interface Horario {
  id: string
  barbeiroId: string
  diaSemana: DiaSemana
  horaInicio: string
  horaFim: string
  almocoInicio: string | null
  almocoFim: string | null
  barbeiro: {
    id: string
    nome: string
  }
}

interface FormularioHorario {
  barbeiroId: string
  diaSemana: DiaSemana
  horaInicio: string
  horaFim: string
  almocoInicio: string
  almocoFim: string
}

const DIAS_SEMANA: { valor: DiaSemana; rotulo: string }[] = [
  { valor: 'SEGUNDA', rotulo: 'Segunda-feira' },
  { valor: 'TERCA', rotulo: 'Terça-feira' },
  { valor: 'QUARTA', rotulo: 'Quarta-feira' },
  { valor: 'QUINTA', rotulo: 'Quinta-feira' },
  { valor: 'SEXTA', rotulo: 'Sexta-feira' },
  { valor: 'SABADO', rotulo: 'Sábado' },
  { valor: 'DOMINGO', rotulo: 'Domingo' },
]

const rotuloDia: Record<DiaSemana, string> = DIAS_SEMANA.reduce(
  (acc, dia) => ({ ...acc, [dia.valor]: dia.rotulo }),
  {} as Record<DiaSemana, string>
)

const formularioInicial: FormularioHorario = {
  barbeiroId: '',
  diaSemana: 'SEGUNDA',
  horaInicio: '',
  horaFim: '',
  almocoInicio: '',
  almocoFim: '',
}

export function GerenciarHorarios() {
  const [barbeiros, setBarbeiros] = useState<Barbeiro[]>([])
  const [barbeiroFiltro, setBarbeiroFiltro] = useState('')

  const [horarios, setHorarios] = useState<Horario[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')

  const [modalAberto, setModalAberto] = useState(false)
  const [editando, setEditando] = useState<Horario | null>(null)
  const [formulario, setFormulario] =
    useState<FormularioHorario>(formularioInicial)
  const [salvando, setSalvando] = useState(false)
  const [erroModal, setErroModal] = useState('')

  async function carregarBarbeiros() {
    try {
      const dados = await api<Barbeiro[]>('/barbeiros')
      setBarbeiros(dados)

      setBarbeiroFiltro((atual) => atual || dados[0]?.id || '')
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : 'Não foi possível carregar os barbeiros.'
      )
    }
  }

  async function carregarHorarios(barbeiroId: string) {
    if (!barbeiroId) {
      setHorarios([])
      setCarregando(false)
      return
    }

    try {
      setCarregando(true)
      setErro('')

      const dados = await api<Horario[]>(
        `/horarios?barbeiroId=${encodeURIComponent(barbeiroId)}`
      )

      setHorarios(dados)
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : 'Não foi possível carregar os horários.'
      )
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    carregarBarbeiros()
  }, [])

  useEffect(() => {
    carregarHorarios(barbeiroFiltro)
  }, [barbeiroFiltro])

  const horariosOrdenados = useMemo(() => {
    const ordem = DIAS_SEMANA.map((dia) => dia.valor)
    return [...horarios].sort(
      (a, b) => ordem.indexOf(a.diaSemana) - ordem.indexOf(b.diaSemana)
    )
  }, [horarios])

  function abrirCadastro() {
    setEditando(null)
    setFormulario({
      ...formularioInicial,
      barbeiroId: barbeiroFiltro || barbeiros[0]?.id || '',
    })
    setErroModal('')
    setModalAberto(true)
  }

  function abrirEdicao(horario: Horario) {
    setEditando(horario)

    setFormulario({
      barbeiroId: horario.barbeiroId,
      diaSemana: horario.diaSemana,
      horaInicio: horario.horaInicio,
      horaFim: horario.horaFim,
      almocoInicio: horario.almocoInicio ?? '',
      almocoFim: horario.almocoFim ?? '',
    })

    setErroModal('')
    setModalAberto(true)
  }

  function fecharModal() {
    if (salvando) return

    setModalAberto(false)
    setEditando(null)
    setFormulario(formularioInicial)
  }

  function atualizarCampo<C extends keyof FormularioHorario>(
    campo: C,
    valor: FormularioHorario[C]
  ) {
    setFormulario((atual) => ({
      ...atual,
      [campo]: valor,
    }))
  }

  async function salvarHorario(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!formulario.barbeiroId) {
      setErroModal('Selecione um barbeiro.')
      return
    }

    if (!formulario.horaInicio || !formulario.horaFim) {
      setErroModal('Informe o horário de início e término.')
      return
    }

    if (formulario.horaInicio >= formulario.horaFim) {
      setErroModal('O horário de início deve ser anterior ao de término.')
      return
    }

    const { almocoInicio, almocoFim } = formulario
    if (Boolean(almocoInicio) !== Boolean(almocoFim)) {
      setErroModal('Informe o início e o fim do horário de almoço.')
      return
    }

    if (
      almocoInicio &&
      !(
        formulario.horaInicio < almocoInicio &&
        almocoInicio < almocoFim &&
        almocoFim < formulario.horaFim
      )
    ) {
      setErroModal(
        'O horário de almoço deve estar dentro do expediente e o início deve ser anterior ao fim.'
      )
      return
    }

    try {
      setSalvando(true)
      setErroModal('')

      if (editando) {
        await api(`/horarios/${editando.id}`, {
          method: 'PUT',
          body: formulario,
        })
      } else {
        await api('/horarios', {
          method: 'POST',
          body: formulario,
        })
      }

      await carregarHorarios(barbeiroFiltro)
      fecharModal()
    } catch (error) {
      setErroModal(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar o horário.'
      )
    } finally {
      setSalvando(false)
    }
  }

  async function excluirHorario(horario: Horario) {
    const confirmar = window.confirm(
      `Deseja realmente excluir o horário de ${rotuloDia[horario.diaSemana]}?`
    )

    if (!confirmar) return

    try {
      setErro('')

      await api(`/horarios/${horario.id}`, {
        method: 'DELETE',
      })

      setHorarios((atual) => atual.filter((item) => item.id !== horario.id))
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : 'Não foi possível excluir o horário.'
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
                HORÁRIOS
              </p>

              <h1 className="text-3xl font-bold tracking-tight text-slate-950 md:text-4xl">
                Gerenciar Horários dos Barbeiros
              </h1>

              <p className="mt-2 text-base text-slate-500">
                Cadastre, consulte, altere e exclua os horários de
                atendimento.
              </p>
            </div>

            <button
              type="button"
              onClick={abrirCadastro}
              disabled={barbeiros.length === 0}
              className="h-12 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span className="mr-2 text-lg">+</span>
              Novo horário
            </button>
          </div>

          {/* Filtro por barbeiro */}
          <div className="mb-6 max-w-xs">
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Filtrar por barbeiro
            </label>

            <select
              value={barbeiroFiltro}
              onChange={(event) => setBarbeiroFiltro(event.target.value)}
              className="h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-sm outline-none transition focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
            >
              {barbeiros.length === 0 && (
                <option value="">Nenhum barbeiro cadastrado</option>
              )}
              {barbeiros.map((barbeiro) => (
                <option key={barbeiro.id} value={barbeiro.id}>
                  {barbeiro.nome}
                </option>
              ))}
            </select>
          </div>

          {/* Erro */}
          {erro && (
            <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {erro}
            </div>
          )}

          <h2 className="mb-3 text-lg font-semibold text-slate-900">
            Horários cadastrados
          </h2>

          {/* Tabela */}
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[700px] border-collapse">
              <thead>
                <tr className="bg-slate-100 text-left text-sm font-semibold text-slate-700">
                  <th className="px-5 py-4">Dia</th>
                  <th className="px-5 py-4">Início</th>
                  <th className="px-5 py-4">Término</th>
                  <th className="px-5 py-4">Almoço</th>
                  <th className="px-5 py-4">Ações</th>
                </tr>
              </thead>

              <tbody>
                {carregando ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-10 text-center text-sm text-slate-500"
                    >
                      Carregando horários...
                    </td>
                  </tr>
                ) : !barbeiroFiltro ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-10 text-center text-sm text-slate-500"
                    >
                      Cadastre um barbeiro para gerenciar seus horários.
                    </td>
                  </tr>
                ) : horariosOrdenados.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-10 text-center text-sm text-slate-500"
                    >
                      Nenhum horário cadastrado para esse barbeiro.
                    </td>
                  </tr>
                ) : (
                  horariosOrdenados.map((horario) => (
                    <tr
                      key={horario.id}
                      className="border-t border-slate-200 text-sm"
                    >
                      <td className="px-5 py-5 font-semibold text-slate-900">
                        {rotuloDia[horario.diaSemana]}
                      </td>

                      <td className="px-5 py-5 text-slate-600">
                        {horario.horaInicio}
                      </td>

                      <td className="px-5 py-5 text-slate-600">
                        {horario.horaFim}
                      </td>

                      <td className="px-5 py-5 text-slate-600">
                        {horario.almocoInicio && horario.almocoFim
                          ? `${horario.almocoInicio} – ${horario.almocoFim}`
                          : 'Sem intervalo'}
                      </td>

                      <td className="px-5 py-5">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => abrirEdicao(horario)}
                            className="rounded-lg bg-slate-100 px-4 py-2 font-medium text-slate-800 transition hover:bg-slate-200"
                          >
                            ✎ Editar
                          </button>

                          <button
                            type="button"
                            onClick={() => excluirHorario(horario)}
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
        </div>
      </div>

      {/* Modal */}
      {modalAberto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-6 flex items-start justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-950">
                  {editando ? 'Editar horário' : 'Novo horário'}
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  {editando
                    ? 'Atualize os dados do horário de atendimento.'
                    : 'Preencha os dados para cadastrar um novo horário.'}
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

            {erroModal && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {erroModal}
              </div>
            )}

            <form onSubmit={salvarHorario} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Barbeiro
                </label>

                <select
                  value={formulario.barbeiroId}
                  onChange={(event) =>
                    atualizarCampo('barbeiroId', event.target.value)
                  }
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
                >
                  <option value="" disabled>
                    Selecione um barbeiro
                  </option>
                  {barbeiros.map((barbeiro) => (
                    <option key={barbeiro.id} value={barbeiro.id}>
                      {barbeiro.nome}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Dia da semana
                </label>

                <select
                  value={formulario.diaSemana}
                  onChange={(event) =>
                    atualizarCampo(
                      'diaSemana',
                      event.target.value as DiaSemana
                    )
                  }
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
                >
                  {DIAS_SEMANA.map((dia) => (
                    <option key={dia.valor} value={dia.valor}>
                      {dia.rotulo}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Horário de início
                  </label>

                  <input
                    type="time"
                    value={formulario.horaInicio}
                    onChange={(event) =>
                      atualizarCampo('horaInicio', event.target.value)
                    }
                    className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Horário de término
                  </label>

                  <input
                    type="time"
                    value={formulario.horaFim}
                    onChange={(event) =>
                      atualizarCampo('horaFim', event.target.value)
                    }
                    className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
                  />
                </div>
              </div>

              <fieldset className="rounded-xl border border-slate-200 p-4">
                <legend className="px-1 text-sm font-medium text-slate-700">
                  Horário de almoço (opcional)
                </legend>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-slate-700">
                      Início do almoço
                    </label>

                    <input
                      type="time"
                      value={formulario.almocoInicio}
                      onChange={(event) =>
                        atualizarCampo('almocoInicio', event.target.value)
                      }
                      className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-slate-700">
                      Fim do almoço
                    </label>

                    <input
                      type="time"
                      value={formulario.almocoFim}
                      onChange={(event) =>
                        atualizarCampo('almocoFim', event.target.value)
                      }
                      className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
                    />
                  </div>
                </div>

                <p className="mt-2 text-xs text-slate-500">
                  Durante o almoço o barbeiro não recebe agendamentos. Deixe em
                  branco se não houver intervalo.
                </p>
              </fieldset>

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
                  {salvando
                    ? 'Salvando...'
                    : editando
                      ? 'Salvar alterações'
                      : 'Cadastrar horário'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  )
}
