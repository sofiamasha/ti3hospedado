import { useEffect, useId, useRef, type ReactNode } from 'react'

export function Modal({ titulo, children, onClose, ocupado = false, returnFocus }: {
  titulo: string; children: ReactNode; onClose: () => void; ocupado?: boolean; returnFocus?: HTMLElement | null
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const tituloId = useId()
  useEffect(() => {
    const anterior = returnFocus ?? document.activeElement as HTMLElement | null
    const dialog = ref.current!
    dialog.showModal()
    return () => {
      dialog.close()
      anterior?.focus()
    }
  }, [returnFocus])

  return (
    <dialog ref={ref} aria-labelledby={tituloId} aria-busy={ocupado}
      className="appointment-modal fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl overflow-y-auto p-6 sm:p-8"
      onCancel={e => { e.preventDefault(); if (!ocupado) onClose() }}
      onClick={e => {
        if (ocupado || e.target !== ref.current) return
        const rect = ref.current!.getBoundingClientRect()
        if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) onClose()
      }}>
      <h2 id={tituloId} className="modal-title mb-6">{titulo}</h2>
      {children}
    </dialog>
  )
}
