import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { api, ApiError } from '../lib/api'
import type { Servico } from '../lib/types'
import { Alert, Button, Card, Field, Input, Textarea } from '../components/ui'

const FORM_VAZIO = { nome: '', preco: '', duracao: '', descricao: '' }

export function Servicos() {
  const [servicos, setServicos] = useState<Servico[]>([])
  const [form, setForm] = useState(FORM_VAZIO)
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [sucesso, setSucesso] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  function set(campo: keyof typeof form) {
    return (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm({ ...form, [campo]: e.target.value })
  }

  async function carregarServicos() {
    try {
      const lista = await api<Servico[]>('/servicos')
      setServicos(lista)
    } catch {
      setErro('Não foi possível carregar os serviços')
    }
  }

  useEffect(() => {
    void carregarServicos()
  }, [])

  function cancelar() {
    setForm(FORM_VAZIO)
    setEditandoId(null)
    setErro(null)
    setSucesso(null)
  }

  function iniciarEdicao(s: Servico) {
    setForm({
      nome: s.nome,
      preco: String(s.preco),
      duracao: String(s.duracao),
      descricao: s.descricao ?? '',
    })
    setEditandoId(s.id)
    setErro(null)
    setSucesso(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setErro(null)
    setSucesso(null)
    setEnviando(true)

    const body = {
      nome: form.nome,
      preco: Number(form.preco),
      duracao: Number(form.duracao),
      descricao: form.descricao || undefined,
    }

    try {
      if (editandoId) {
        await api(`/servicos/${editandoId}`, { method: 'PUT', body })
        setSucesso('Serviço atualizado com sucesso!')
      } else {
        await api('/servicos', { method: 'POST', body })
        setSucesso('Serviço cadastrado com sucesso!')
      }
      cancelar()
      await carregarServicos()
    } catch (err) {
      setErro(err instanceof ApiError ? err.message : 'Erro ao salvar serviço')
    } finally {
      setEnviando(false)
    }
  }

  async function excluir(id: string, nome: string) {
    if (!confirm(`Tem certeza que deseja excluir o serviço "${nome}"?`)) return
    try {
      await api(`/servicos/${id}`, { method: 'DELETE' })
      setSucesso(`Serviço "${nome}" excluído com sucesso`)
      setErro(null)
      await carregarServicos()
    } catch (err) {
      setErro(err instanceof ApiError ? err.message : 'Erro ao excluir serviço')
    }
  }

  return (
    <div className="space-y-8">
      {/* ---------- Formulário ---------- */}
      <Card className="mx-auto w-full max-w-lg">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold text-slate-900">
            {editandoId ? 'Editar' : 'Cadastrar'} Serviço
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {editandoId
              ? 'Altere os dados abaixo e salve'
              : 'Preencha os dados do novo serviço'}
          </p>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          {erro && <Alert>{erro}</Alert>}
          {sucesso && (
            <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
              {sucesso}
            </div>
          )}

          <Field label="Nome do serviço">
            <Input
              value={form.nome}
              onChange={set('nome')}
              required
              autoFocus
              placeholder="Ex: Corte Masculino"
            />
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Preço (R$)">
              <Input
                type="number"
                step="0.01"
                min="0.01"
                value={form.preco}
                onChange={set('preco')}
                required
                placeholder="0,00"
              />
            </Field>

            <Field label="Duração (min)">
              <Input
                type="number"
                min="1"
                value={form.duracao}
                onChange={set('duracao')}
                required
                placeholder="30"
              />
            </Field>
          </div>

          <Field label="Descrição (opcional)">
            <Textarea
              value={form.descricao}
              onChange={set('descricao')}
              placeholder="Breve descrição do serviço"
            />
          </Field>

          <div className="flex gap-3">
            <Button type="submit" className="flex-1" disabled={enviando}>
              {enviando
                ? 'Salvando…'
                : editandoId
                  ? 'Atualizar serviço'
                  : 'Salvar serviço'}
            </Button>
            <Button type="button" variante="secundario" onClick={cancelar}>
              Cancelar
            </Button>
          </div>
        </form>
      </Card>

      {/* ---------- Lista de serviços ---------- */}
      <Card className="mx-auto w-full max-w-lg">
        <h2 className="mb-4 text-lg font-semibold text-slate-900">
          Serviços cadastrados
        </h2>

        {servicos.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhum serviço cadastrado.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {servicos.map((s) => (
              <div key={s.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="font-medium text-slate-900">{s.nome}</p>
                  <p className="text-sm text-slate-500">
                    R$ {s.preco.toFixed(2)} · {s.duracao} min
                  </p>
                  {s.descricao && (
                    <p className="mt-0.5 text-xs text-slate-400">{s.descricao}</p>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => iniciarEdicao(s)}
                    className="rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition"
                  >
                    Editar
                  </button>
                  <button
                    onClick={() => void excluir(s.id, s.nome)}
                    className="rounded-md px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 transition"
                  >
                    Excluir
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}
