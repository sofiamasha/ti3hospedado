import { Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { RequireAuth } from './auth/RequireAuth'
import { Login } from './pages/Login'
import { Register } from './pages/Register'
import { AlterarSenha } from './pages/AlterarSenha'
import { Painel } from './pages/Painel'
import { GerenciarBarbeiros } from './pages/GerenciarBarbeiros'
import { GerenciarClientes } from './pages/GerenciarClientes'
import { GerenciarHorarios } from './pages/GerenciarHorarios'
import { Servicos } from './pages/Servicos'
import { Catalogo } from './pages/Catalogo'
import { Agendamento } from './pages/Agendamento'
import { Agendamentos } from './pages/Agendamentos'
import { ConsultarAgendamentos } from './pages/ConsultarAgendamentos'
import { HorariosDisponiveis } from './pages/HorariosDisponiveis'
import { MinhaAgenda } from './pages/MinhaAgenda'
import { MeusDados } from './pages/MeusDados'
import { AgendarCliente } from './pages/AgendarCliente'
import { RegistrarPagamento } from './pages/RegistrarPagamento'
import { RelatorioClientesAtendidos } from './pages/RelatorioClientesAtendidos'
import { FaturamentoPorPeriodo } from './pages/FaturamentoPorPeriodo'

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/registrar" element={<Register />} />
      <Route path="/alterar-senha" element={<AlterarSenha />} />

      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route index element={<Painel />} />

        <Route path="meus-dados" element={<MeusDados />} />

        <Route
          path="consultar-agendamentos"
          element={
            <RequireAuth roles={['ADMIN']}>
              <ConsultarAgendamentos />
            </RequireAuth>
          }
        />

        <Route
          path="minha-agenda"
          element={
            <RequireAuth roles={['BARBEIRO', 'ADMIN']}>
              <MinhaAgenda />
            </RequireAuth>
          }
        />

        <Route
          path="agendar-cliente"
          element={
            <RequireAuth roles={['BARBEIRO', 'ADMIN']}>
              <AgendarCliente />
            </RequireAuth>
          }
        />

        <Route
          path="agendamento"
          element={
            <RequireAuth roles={['CLIENTE']}>
              <Agendamento />
            </RequireAuth>
          }
        />

        <Route
          path="agendamentos"
          element={
            <RequireAuth roles={['CLIENTE']}>
              <Agendamentos />
            </RequireAuth>
          }
        />

        <Route
          path="agendamentos/cancelar"
          element={
            <RequireAuth roles={['CLIENTE']}>
              <Navigate to="/agendamentos" replace />
            </RequireAuth>
          }
        />

        <Route
          path="/barbeiros"
          element={
            <RequireAuth roles={['ADMIN']}>
              <GerenciarBarbeiros />
            </RequireAuth>
          }
        />

        <Route
          path="clientes"
          element={
            <RequireAuth roles={['ADMIN']}>
              <GerenciarClientes />
            </RequireAuth>
          }
        />

        <Route
          path="/horarios"
          element={
            <RequireAuth roles={['ADMIN']}>
              <GerenciarHorarios />
            </RequireAuth>
          }
        />

        <Route path="catalogo" element={<Catalogo />} />

        <Route
          path="horarios-disponiveis"
          element={<HorariosDisponiveis />}
        />

        <Route
          path="servicos"
          element={
            <RequireAuth roles={['ADMIN']}>
              <Servicos />
            </RequireAuth>
          }
        />

        <Route
          path="pagamentos"
          element={
            <RequireAuth roles={['ADMIN', 'BARBEIRO']}>
              <RegistrarPagamento />
            </RequireAuth>
          }
        />

        <Route
          path="relatorio-clientes-atendidos"
          element={
            <RequireAuth roles={['ADMIN']}>
              <RelatorioClientesAtendidos />
            </RequireAuth>
          }
        />

        <Route
          path="/relatorio-faturamento"
          element={
            <RequireAuth roles={['ADMIN']}>
              <FaturamentoPorPeriodo />
            </RequireAuth>
          }
        />


      </Route> 
     
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
