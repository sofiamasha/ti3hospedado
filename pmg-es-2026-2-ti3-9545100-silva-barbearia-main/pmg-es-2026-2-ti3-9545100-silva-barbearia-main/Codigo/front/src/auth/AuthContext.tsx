import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, getToken, setToken } from '../lib/api'
import type { Usuario } from '../lib/types'

interface LoginResposta {
  token: string
  usuario: Usuario
}

interface AuthContextValue {
  usuario: Usuario | null
  carregando: boolean
  login: (email: string, senha: string) => Promise<void>
  registrar: (dados: { nome: string; email: string; senha: string; telefone: string }) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null)
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    if (!getToken()) {
      setCarregando(false)
      return
    }
    api<Usuario>('/auth/me')
      .then(setUsuario)
      .catch(() => {
        setToken(null)
        setUsuario(null)
      })
      .finally(() => setCarregando(false))
  }, [])

  async function login(email: string, senha: string) {
    const { token, usuario } = await api<LoginResposta>('/auth/login', {
      method: 'POST',
      body: { email, senha },
      auth: false,
    })
    setToken(token)
    setUsuario(usuario)
  }

  async function registrar(dados: { nome: string; email: string; senha: string; telefone: string }) {
    const { token, usuario } = await api<LoginResposta>('/auth/register', {
      method: 'POST',
      body: dados,
      auth: false,
    })
    setToken(token)
    setUsuario(usuario)
  }

  function logout() {
    setToken(null)
    setUsuario(null)
  }

  const value = useMemo(
    () => ({ usuario, carregando, login, registrar, logout }),
    [usuario, carregando],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth precisa estar dentro de <AuthProvider>')
  return ctx
}
