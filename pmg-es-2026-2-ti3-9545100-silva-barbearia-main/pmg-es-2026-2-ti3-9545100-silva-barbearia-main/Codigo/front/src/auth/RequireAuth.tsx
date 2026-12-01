import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './AuthContext'
import type { Role } from '../lib/types'

export function RequireAuth({ children, roles }: { children: ReactNode; roles?: Role[] }) {
  const { usuario, carregando } = useAuth()
  const location = useLocation()

  if (carregando) {
    return <div className="p-8 text-sm text-slate-500">Carregando…</div>
  }

  if (!usuario) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  if (roles && !roles.includes(usuario.role)) {
    return <Navigate to="/" replace />
  }

  return <>{children}</>
}
