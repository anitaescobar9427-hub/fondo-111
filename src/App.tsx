import { useEffect, useState } from 'react'
import { HashRouter, Route, Routes } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import Layout from './components/Layout'
import { cargarDesdeSupabase, embebido } from './lib/data'
import { DataCtx } from './lib/store'
import { supabase } from './lib/supabase'
import type { FondoData } from './lib/types'
import Fondo from './pages/Fondo'
import Mapa from './pages/Mapa'
import Proyectos from './pages/Proyectos'
import Proyecto from './pages/Proyecto'
import Deuda from './pages/Deuda'
import Login from './pages/Login'
import Tesoreria from './pages/Tesoreria'

function Rutas({ data, modo }: { data: FondoData; modo: 'local' | 'nube' }) {
  return (
    <DataCtx.Provider value={data}>
      <HashRouter>
        <Routes>
          <Route element={<Layout modo={modo} />}>
            <Route index element={<Fondo />} />
            <Route path="mapa" element={<Mapa />} />
            <Route path="proyectos" element={<Proyectos />} />
            <Route path="proyectos/:id" element={<Proyecto />} />
            <Route path="deuda" element={<Deuda />} />
            <Route path="tesoreria" element={<Tesoreria local={modo === 'local'} />} />
          </Route>
        </Routes>
      </HashRouter>
    </DataCtx.Provider>
  )
}

const Centro = ({ children }: { children: React.ReactNode }) => <div className="grid min-h-full place-items-center px-6 text-center text-sm text-ink-300">{children}</div>

export default function App() {
  const local = embebido()
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(!supabase)
  const [data, setData] = useState<FondoData | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    if (local || !supabase) return
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true) })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [local])

  useEffect(() => {
    if (!session) { setData(null); return }
    cargarDesdeSupabase().then(setData).catch(e => setErr(e.message ?? String(e)))
  }, [session])

  if (local) return <Rutas data={local} modo="local" />
  if (!supabase) return <Centro>La app no está conectada a la base de datos (faltan VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY).</Centro>
  if (!ready) return <Centro>Cargando…</Centro>
  if (!session) return <Login />
  if (err) return <Centro>No pudimos leer los datos: {err}. Si es tu primer ingreso, pide que te agreguen como miembro del fondo.</Centro>
  if (!data) return <Centro>Cargando el fondo…</Centro>
  return <Rutas data={data} modo="nube" />
}
