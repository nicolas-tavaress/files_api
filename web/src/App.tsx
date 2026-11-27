import { Navigate, Route, Routes } from 'react-router-dom'
import { RotaProtegida, SomenteDeslogado } from './auth/RotaProtegida'
import { Layout } from './components/Layout'
import Apresentacao from './pages/Apresentacao'
import Login from './pages/Login'
import MateriaDetalhe from './pages/MateriaDetalhe'
import MaterialDetalhe from './pages/MaterialDetalhe'
import NaoEncontrada from './pages/NaoEncontrada'
import SalaEntrar from './pages/SalaEntrar'
import TurmaDetalhe from './pages/TurmaDetalhe'
import Turmas from './pages/Turmas'

export default function App() {
  return (
    <Routes>
      <Route element={<SomenteDeslogado />}>
        <Route path="/login" element={<Login />} />
        <Route path="/cadastro" element={<Login />} />
      </Route>

      {/* Públicas: gerar sala e entrar nela pelo link/QR, sem conta. */}
      <Route path="/apresentar" element={<Apresentacao />} />
      <Route path="/sala/:token" element={<SalaEntrar />} />

      <Route element={<RotaProtegida />}>
        <Route element={<Layout />}>
          <Route path="/" element={<Navigate to="/turmas" replace />} />
          <Route path="/turmas" element={<Turmas />} />
          <Route path="/turmas/:turmaId" element={<TurmaDetalhe />} />
          <Route path="/materias/:materiaId" element={<MateriaDetalhe />} />
          <Route path="/materiais/:materialId" element={<MaterialDetalhe />} />
        </Route>
      </Route>

      <Route path="*" element={<NaoEncontrada />} />
    </Routes>
  )
}
