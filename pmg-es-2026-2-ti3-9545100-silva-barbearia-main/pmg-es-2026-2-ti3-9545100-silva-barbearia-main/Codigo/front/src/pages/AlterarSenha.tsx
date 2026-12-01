import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, ApiError } from '../lib/api'
import { Alert, Button, Card, Field, Input } from '../components/ui'

type Etapa = 'email' | 'codigo' | 'sucesso'

export function AlterarSenha() {
  const navigate = useNavigate()
  const [etapa, setEtapa] = useState<Etapa>('email')
  const [email, setEmail] = useState('')
  const [codigo, setCodigo] = useState('')
  const [novaSenha, setNovaSenha] = useState('')
  const [confirmacao, setConfirmacao] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  async function solicitarCodigo() {
    setErro(null)
    setAviso(null)
    setEnviando(true)
    try {
      await api('/auth/alterar-senha/codigo', { method: 'POST', body: { email }, auth: false })
      setEtapa('codigo')
      setAviso(`Se existir uma conta com ${email}, enviamos um código de 6 dígitos. Ele vale por 15 minutos.`)
    } catch (err) {
      setErro(err instanceof ApiError ? err.message : 'Não foi possível enviar o código')
    } finally {
      setEnviando(false)
    }
  }

  function onSubmitEmail(e: FormEvent) {
    e.preventDefault()
    void solicitarCodigo()
  }

  async function onSubmitSenha(e: FormEvent) {
    e.preventDefault()
    setErro(null)

    if (!/^\d{6}$/.test(codigo)) {
      setErro('Informe o código de 6 dígitos enviado para o seu e-mail.')
      return
    }
    if (novaSenha.length < 6) {
      setErro('A nova senha deve ter ao menos 6 caracteres.')
      return
    }
    if (novaSenha !== confirmacao) {
      setErro('A confirmação não confere com a nova senha.')
      return
    }

    setEnviando(true)
    try {
      await api('/auth/alterar-senha', {
        method: 'POST',
        body: { email, codigo, novaSenha },
        auth: false,
      })
      setEtapa('sucesso')
    } catch (err) {
      setErro(err instanceof ApiError ? err.message : 'Não foi possível alterar a senha')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <Card className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="text-2xl font-bold text-slate-900">
            Barber<span className="text-amber-600">Flow</span>
          </div>
          <p className="mt-1 text-sm text-slate-500">Alterar senha</p>
        </div>
        {etapa === 'sucesso' && (
          <div className="space-y-4">
            <div role="status" className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
              Senha alterada com sucesso.
            </div>
            <Button type="button" className="w-full" onClick={() => navigate('/login')}>
              Voltar para o login
            </Button>
          </div>
        )}
        {etapa === 'email' && (
          <form onSubmit={onSubmitEmail} className="space-y-4">
            {erro && <Alert>{erro}</Alert>}
            <Field label="E-mail">
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
            </Field>
            <Button type="submit" className="w-full" disabled={enviando}>
              {enviando ? 'Enviando…' : 'Enviar código'}
            </Button>
          </form>
        )}
        {etapa === 'codigo' && (
          <form onSubmit={onSubmitSenha} className="space-y-4">
            {aviso && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">{aviso}</div>
            )}
            {erro && <Alert>{erro}</Alert>}
            <Field label="Código de verificação">
              <Input
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={codigo}
                onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))}
                required
                autoFocus
              />
            </Field>
            <Field label="Nova senha">
              <Input type="password" value={novaSenha} onChange={(e) => setNovaSenha(e.target.value)} required minLength={6} />
            </Field>
            <Field label="Confirmar nova senha">
              <Input type="password" value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} required minLength={6} />
            </Field>
            <Button type="submit" className="w-full" disabled={enviando}>
              {enviando ? 'Salvando…' : 'Alterar senha'}
            </Button>
            <div className="flex justify-between text-sm">
              <button
                type="button"
                className="font-medium text-slate-600 underline hover:text-slate-900"
                onClick={() => {
                  setEtapa('email')
                  setCodigo('')
                  setErro(null)
                  setAviso(null)
                }}
              >
                Trocar e-mail
              </button>
              <button
                type="button"
                className="font-medium text-slate-600 underline hover:text-slate-900 disabled:opacity-50"
                onClick={() => void solicitarCodigo()}
                disabled={enviando}
              >
                Reenviar código
              </button>
            </div>
          </form>
        )}
        {etapa !== 'sucesso' && (
          <p className="mt-4 text-center text-sm text-slate-500">
            <Link to="/login" className="font-medium text-slate-900 underline">
              Voltar para o login
            </Link>
          </p>
        )}
      </Card>
    </div>
  )
}
