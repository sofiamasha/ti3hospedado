import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { Icon, type NomeIcone } from './Icon'
import type { Role } from '../lib/types'

const rotuloRole: Record<Role, string> = {
  ADMIN: 'Administrador',
  BARBEIRO: 'Barbeiro',
  CLIENTE: 'Cliente',
}

const rotuloMenu: Record<Role, string> = {
  ADMIN: 'Menu administrativo',
  BARBEIRO: 'Menu principal',
  CLIENTE: 'Menu do cliente',
}

interface ItemMenu { to: string; rotulo: string; icone: NomeIcone; ativo?: boolean }
interface GrupoMenu { titulo: string; itens: ItemMenu[] }

function gruposDoMenu(role: Role, naAgenda: boolean): GrupoMenu[] {
  if (role === 'ADMIN') return [
    { titulo: 'Agenda', itens: [
      { to: '/consultar-agendamentos', rotulo: 'Consultar Agendamentos', icone: 'calendario' },
      { to: '/agendar-cliente', rotulo: 'Agendar cliente', icone: 'calendarioMais' },
      { to: '/horarios', rotulo: 'Horários', icone: 'relogio' },
    ] },
    { titulo: 'Cadastros', itens: [
      { to: '/clientes', rotulo: 'Clientes', icone: 'usuarios' },
      { to: '/barbeiros', rotulo: 'Barbeiros', icone: 'tesoura' },
      { to: '/servicos', rotulo: 'Serviços', icone: 'lista' },
      { to: '/catalogo', rotulo: 'Catálogo', icone: 'livro' },
    ] },
    { titulo: 'Financeiro', itens: [
      { to: '/pagamentos', rotulo: 'Pagamentos', icone: 'cartao' },
      { to: '/relatorio-clientes-atendidos', rotulo: 'Relatório', icone: 'documento' },
      { to: '/relatorio-faturamento', rotulo: 'Faturamento', icone: 'grafico' },
    ] },
  ]
  if (role === 'BARBEIRO') return [
    { titulo: 'Agenda', itens: [
      { to: '/minha-agenda', rotulo: 'Minha Agenda', icone: 'calendario' },
      { to: '/agendar-cliente', rotulo: 'Agendar cliente', icone: 'calendarioMais' },
    ] },
    { titulo: 'Atendimento', itens: [
      { to: '/pagamentos', rotulo: 'Pagamentos', icone: 'cartao' },
      { to: '/catalogo', rotulo: 'Catálogo', icone: 'livro' },
    ] },
  ]
  return [
    { titulo: 'Atendimento', itens: [
      // Agendamento fica ativo também em Meus agendamentos e Consultar horários.
      { to: '/agendamento', rotulo: 'Agendamento', icone: 'calendario', ativo: naAgenda },
      { to: '/catalogo', rotulo: 'Catálogo', icone: 'livro' },
    ] },
  ]
}

function iniciais(nome: string) {
  return nome.split(/\s+/).filter(Boolean).slice(0, 2).map(parte => parte[0]?.toUpperCase()).join('')
}

export function Layout() {
  const { usuario, logout } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const naAgenda = pathname.startsWith('/agendamento') || pathname === '/horarios-disponiveis'

  function sair() {
    logout()
    navigate('/login')
  }

  return (
    <div className="app-shell">
      <header className="app-sidebar">
        <div className="app-sidebar__top">
          <div>
            <Link to="/" className="app-logo">
              <span className="app-logo__marca" aria-hidden="true"><Icon nome="tesoura" tamanho={16} /></span>
              <span>Barber<span className="app-logo__destaque">Flow</span></span>
            </Link>
            <p className="app-sidebar__sub">Silva Barbearia</p>
          </div>

          {/* No celular o usuário fica na barra superior; no desktop, no rodapé do menu. */}
          <div className="app-usuario lg:hidden">
            <div className="app-usuario__acoes">
              <Link to="/meus-dados" className="app-acao-escura">Editar dados</Link>
              <button type="button" className="app-acao-escura" onClick={sair}>Sair</button>
            </div>
          </div>
        </div>

        {usuario && (
          <nav aria-label={rotuloMenu[usuario.role]} className="app-nav">
            {gruposDoMenu(usuario.role, naAgenda).map(grupo => (
              <div key={grupo.titulo} className="app-nav__grupo">
                <p className="app-nav__titulo" aria-hidden="true">{grupo.titulo}</p>
                {grupo.itens.map(item => item.ativo === undefined ? (
                  <NavLink key={item.to} to={item.to} className="app-nav__link">
                    <Icon nome={item.icone} />{item.rotulo}
                  </NavLink>
                ) : (
                  <Link key={item.to} to={item.to} aria-current={item.ativo ? 'page' : undefined} className="app-nav__link">
                    <Icon nome={item.icone} />{item.rotulo}
                  </Link>
                ))}
              </div>
            ))}
          </nav>
        )}

        {usuario && (
          <div className="app-usuario hidden lg:flex">
            <div className="app-usuario__perfil">
              <span className="app-usuario__avatar" aria-hidden="true">{iniciais(usuario.nome)}</span>
              <div className="app-usuario__info">
                <p className="app-usuario__nome">{usuario.nome}</p>
                <p className="app-usuario__papel">{rotuloRole[usuario.role]}</p>
              </div>
            </div>
            <div className="app-usuario__acoes">
              <Link to="/meus-dados" className="app-acao-escura"><Icon nome="lapis" tamanho={15} />Editar dados</Link>
              <button type="button" className="app-acao-escura" onClick={sair}><Icon nome="sair" tamanho={15} />Sair</button>
            </div>
          </div>
        )}
      </header>

      <main className="app-main">
        <div className="app-content">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
