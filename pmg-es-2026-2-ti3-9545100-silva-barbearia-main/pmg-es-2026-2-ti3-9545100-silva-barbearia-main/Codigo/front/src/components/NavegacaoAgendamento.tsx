import { NavLink } from 'react-router-dom'

export function NavegacaoAgendamento() {
  return (
    <nav aria-label="Opções de agendamento" className="flex flex-wrap gap-1 border-b border-slate-200">
      {[
        ['/agendamento', 'Novo agendamento'],
        ['/agendamentos', 'Meus agendamentos'],
        ['/horarios-disponiveis', 'Consultar horários'],
      ].map(([to, label]) => (
        <NavLink
          key={to}
          to={to}
          end
          className={({ isActive }) => `inline-flex min-h-11 items-center border-b-2 px-4 py-3 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-sky-600 ${isActive ? 'border-sky-600 text-sky-700' : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'}`}
        >
          {label}
        </NavLink>
      ))}
    </nav>
  )
}
