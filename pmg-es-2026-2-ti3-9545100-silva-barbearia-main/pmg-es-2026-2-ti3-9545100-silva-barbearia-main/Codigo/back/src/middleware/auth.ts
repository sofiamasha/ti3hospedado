import type { NextFunction, Request, RequestHandler, Response } from 'express'
import type { Role } from '@prisma/client'
import { verificarToken, type TokenPayload } from '../lib/auth'

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      usuario?: TokenPayload
    }
  }
}

export const requireAuth: RequestHandler = (req, res, next) => {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ message: 'Token de autenticação ausente' })
    return
  }

  try {
    req.usuario = verificarToken(header.slice('Bearer '.length))
    next()
  } catch {
    res.status(401).json({ message: 'Token inválido ou expirado' })
  }
}

export function requireRole(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.usuario) {
      res.status(401).json({ message: 'Não autenticado' })
      return
    }
    if (!roles.includes(req.usuario.role)) {
      res.status(403).json({ message: 'Acesso negado para o seu perfil' })
      return
    }
    next()
  }
}
