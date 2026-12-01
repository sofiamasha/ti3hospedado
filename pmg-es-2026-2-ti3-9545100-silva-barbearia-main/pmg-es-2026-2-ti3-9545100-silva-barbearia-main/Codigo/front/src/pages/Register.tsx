import { useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { ApiError } from '../lib/api'
import { Alert, Button, Card, Field, Input } from '../components/ui'

export function Register() {
  const { registrar } = useAuth()
  const navigate = useNavigate()

  const [form, setForm] = useState({ nome: '', email: '', telefone: '', senha: '' })
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  function set(campo: keyof typeof form) {
    return (e: ChangeEvent<HTMLInputElement>) => setForm({ ...form, [campo]: e.target.value })
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setErro(null)
    setEnviando(true)
    try {
      await registrar(form)
      navigate('/', { replace: true })
    } catch (err) {
      setErro(err instanceof ApiError ? err.message : 'Não foi possível cadastrar')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <Card className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="text-2xl font-bold text-slate-900">Criar conta</div>
          <p className="mt-1 text-sm text-slate-500">Cadastro de novo usuário</p>
        </div>
        <form onSubmit={onSubmit} className="space-y-4">
          {erro && <Alert>{erro}</Alert>}
          <Field label="Nome completo">
            <Input value={form.nome} onChange={set('nome')} required autoFocus />
          </Field>
          <Field label="E-mail">
            <Input type="email" value={form.email} onChange={set('email')} required />
          </Field>
          <Field label="Telefone">
            <Input value={form.telefone} onChange={set('telefone')} required placeholder="(31) 90000-0000" />
          </Field>
          <Field label="Senha">
            <Input type="password" value={form.senha} onChange={set('senha')} required minLength={6} />
          </Field>
          <Button type="submit" className="w-full" disabled={enviando}>
            {enviando ? 'Cadastrando…' : 'Cadastrar'}
          </Button>
        </form>
        <p className="mt-4 text-center text-sm text-slate-500">
          Já tem conta?{' '}
          <Link to="/login" className="font-medium text-slate-900 underline">
            Entrar
          </Link>
        </p>
      </Card>
    </div>
  )
}
