import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react'
import { Icon, type NomeIcone } from './Icon'

// "azul" é mantido por compatibilidade com as telas existentes e segue o estilo primário.
type Variante = 'primario' | 'secundario' | 'azul' | 'destrutivo' | 'escuro'

const variantes: Record<Variante, string> = {
  primario: 'btn--primario',
  azul: 'btn--primario',
  secundario: 'btn--secundario',
  destrutivo: 'btn--destrutivo',
  escuro: 'btn--escuro',
}

export function Button({
  variante = 'primario',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante }) {
  return <button className={`btn ${variantes[variante]} ${className}`} {...props} />
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      {children}
    </label>
  )
}

export function Input({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`input ${className}`} {...props} />
}

export function Textarea({ className = '', ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`input ${className}`} rows={3} {...props} />
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`card ${className}`}>{children}</div>
}

export function Alert({ children }: { children: ReactNode }) {
  return <div role="alert" className="alert">{children}</div>
}

export function PageHeader({ titulo, tituloId, subtitulo, descricao, acoes }: {
  titulo: string; tituloId?: string; subtitulo?: ReactNode; descricao?: ReactNode; acoes?: ReactNode
}) {
  return (
    <div className="page-header">
      <div className="min-w-0">
        {subtitulo && <p className="page-eyebrow">{subtitulo}</p>}
        <h1 id={tituloId} className="page-title">{titulo}</h1>
        {descricao && <p className="page-description">{descricao}</p>}
      </div>
      {acoes && <div className="page-actions">{acoes}</div>}
    </div>
  )
}

export function Kpi({ rotulo, valor, legenda, icone }: {
  rotulo: string; valor: ReactNode; legenda?: ReactNode; icone?: NomeIcone
}) {
  return (
    <div className="kpi">
      <dt className="kpi__rotulo">{icone && <Icon nome={icone} tamanho={16} />}{rotulo}</dt>
      <dd className="kpi__valor">{valor}</dd>
      {legenda && <dd className="kpi__legenda">{legenda}</dd>}
    </div>
  )
}
