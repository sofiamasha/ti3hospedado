import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { Card } from '../components/ui'

export function Painel() {
  const { usuario } = useAuth()

  return <div className="space-y-6">
    <Card>
      <p className="mb-2 text-sm font-semibold text-sky-700">SILVA BARBEARIA</p>
      <h1 className="text-2xl font-bold">Olá, {usuario?.nome}!</h1>
      <p className="mt-2 text-slate-500">{usuario?.role === 'CLIENTE' ? 'Seu próximo atendimento começa aqui. Como podemos ajudar hoje?' : 'Acesse as funcionalidades disponíveis no menu para gerenciar a barbearia.'}</p>
    </Card>
    {usuario?.role === 'CLIENTE' && <div className="max-w-xl">
      {[
        ['/agendamento', 'Agendamento', 'Reserve um horário ou acesse Meus agendamentos para consultar e cancelar seus atendimentos.'],
      ].map(([to, titulo, descricao]) => <Link key={to} to={to} className="block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600">
        <Card className="h-full transition hover:border-sky-300 hover:shadow-md"><h2 className="font-semibold text-sky-700">{titulo}</h2><p className="mt-3 text-sm leading-6 text-slate-500">{descricao}</p><p aria-hidden="true" className="mt-5 text-sm font-semibold text-sky-700">Acessar →</p></Card>
      </Link>)}
    </div>}
  </div>
}
