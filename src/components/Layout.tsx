import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { LayoutDashboard, Network, FolderKanban, Landmark, LogOut, Wallet } from 'lucide-react'
import { useFondo } from '../lib/store'
import { supabase } from '../lib/supabase'

const NAV = [
  { to: '/', label: 'Fondo', icon: LayoutDashboard, end: true },
  { to: '/mapa', label: 'Mapa del fondo', icon: Network },
  { to: '/proyectos', label: 'Proyectos', icon: FolderKanban },
  { to: '/deuda', label: 'Deuda y acreedores', icon: Landmark },
  { to: '/tesoreria', label: 'Tesorería', icon: Wallet },
]

export default function Layout({ modo }: { modo: 'local' | 'nube' }) {
  const d = useFondo()
  const loc = useLocation()
  const full = loc.pathname.startsWith('/mapa')
  return (
    <div className="flex min-h-full">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-white/[.07] bg-ink-900/80 px-4 py-6 backdrop-blur-xl lg:flex">
        <div className="flex items-center gap-3 px-2">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-violeta to-cian text-sm font-extrabold text-[#fff] shadow-lg shadow-violeta/30">111</div>
          <div>
            <div className="text-sm font-bold text-white">Fondo Familiar</div>
            <div className="text-[11px] text-ink-400">Tablero gerencial</div>
          </div>
        </div>
        <nav className="mt-8 flex flex-col gap-1">
          {NAV.map(n => (
            <NavLink key={n.to} to={n.to} end={n.end}
              className={({ isActive }) => `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${isActive ? 'bg-gradient-to-r from-violeta/25 to-cian/10 text-white ring-1 ring-violeta/30' : 'text-ink-300 hover:bg-white/[.04] hover:text-white'}`}>
              <n.icon size={18} className="opacity-90" />{n.label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto space-y-3 px-2 text-[11px] text-ink-400">
          <div className="rounded-xl border border-white/[.06] bg-ink-900/60 p-3">
            <div className="font-semibold text-ink-300">Fuente de datos</div>
            <div className="mt-1 leading-relaxed">{d.fuente}</div>
            <div className="mt-2"><span className={`chip ${modo === 'local' ? 'bg-ambar/15 text-ambar' : 'bg-esmeralda/15 text-esmeralda'}`}>{modo === 'local' ? 'Vista local' : 'En la nube'}</span></div>
          </div>
          {modo === 'nube' && supabase && (
            <button onClick={() => supabase!.auth.signOut()} className="flex items-center gap-2 text-ink-300 hover:text-white"><LogOut size={14} /> Cerrar sesión</button>
          )}
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <nav className="sticky top-0 z-20 flex gap-1 overflow-x-auto border-b border-white/[.05] bg-ink-950/80 px-3 py-2 backdrop-blur lg:hidden">
          {NAV.map(n => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold ${isActive ? 'bg-violeta/25 text-white' : 'text-ink-300'}`}>
              <n.icon size={15} />{n.label}
            </NavLink>
          ))}
        </nav>
        <main className={full ? 'flex-1' : 'mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-8 sm:py-8'}><Outlet /></main>
      </div>
    </div>
  )
}

export function PageHeader({ eyebrow, title, children, right }: { eyebrow?: string; title: React.ReactNode; children?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <div className="text-[11px] font-bold uppercase tracking-[.14em] text-violeta">{eyebrow}</div>}
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-[32px]">{title}</h1>
        {children && <div className="mt-2 max-w-3xl text-sm text-ink-300">{children}</div>}
      </div>
      {right}
    </div>
  )
}
