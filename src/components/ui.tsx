import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

export const PALETA = ['#8b5cf6', '#22d3ee', '#34d399', '#fbbf24', '#fb7185', '#60a5fa', '#e879f9', '#a3e635', '#fb923c', '#2dd4bf', '#f472b6', '#c084fc']

export function Card({ title, subtitle, right, children, className = '' }: { title?: ReactNode; subtitle?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card p-5 ${className}`}>
      {(title || right) && (
        <header className="mb-4 flex items-start justify-between gap-4">
          <div>
            {title && <h3 className="text-[15px] font-semibold text-white">{title}</h3>}
            {subtitle && <p className="mt-0.5 text-xs text-ink-400">{subtitle}</p>}
          </div>
          {right}
        </header>
      )}
      {children}
    </section>
  )
}

export function Kpi({ label, value, hint, icon: Icon, tone = 'violeta', trend }: { label: string; value: ReactNode; hint?: ReactNode; icon?: LucideIcon; tone?: Tone; trend?: 'up' | 'down' | null }) {
  const t = TONOS[tone]
  return (
    <div className="card relative overflow-hidden p-4">
      <div className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full opacity-30 blur-2xl" style={{ background: t.c }} />
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[.08em] text-ink-400">
        {Icon && <span className="grid h-6 w-6 place-items-center rounded-lg" style={{ background: t.bg, color: t.c }}><Icon size={14} /></span>}
        {label}
      </div>
      <div className="num mt-2 text-[26px] font-bold leading-tight text-white">{value}</div>
      {hint && <div className={`mt-1 text-xs ${trend === 'down' ? 'text-rosa' : trend === 'up' ? 'text-esmeralda' : 'text-ink-400'}`}>{hint}</div>}
    </div>
  )
}

export type Tone = 'violeta' | 'cian' | 'esmeralda' | 'ambar' | 'rosa' | 'cielo' | 'fucsia' | 'gris'
export const TONOS: Record<Tone, { c: string; bg: string }> = {
  violeta: { c: '#7c3aed', bg: 'rgba(139,92,246,.16)' },
  cian: { c: '#0e7490', bg: 'rgba(34,211,238,.14)' },
  esmeralda: { c: '#047857', bg: 'rgba(52,211,153,.14)' },
  ambar: { c: '#b45309', bg: 'rgba(251,191,36,.14)' },
  rosa: { c: '#be123c', bg: 'rgba(251,113,133,.14)' },
  cielo: { c: '#1d4ed8', bg: 'rgba(96,165,250,.14)' },
  fucsia: { c: '#a21caf', bg: 'rgba(232,121,249,.14)' },
  gris: { c: '#4a5373', bg: 'rgba(163,171,209,.12)' },
}

export function semaforoTone(s?: string | null): Tone {
  if (s === 'Sólido') return 'esmeralda'
  if (s === 'Ajustado') return 'ambar'
  if (s === 'Crítico') return 'rosa'
  return 'gris'
}
export function rolTone(r?: string | null): Tone {
  if (r === 'Fuente de Capital') return 'esmeralda'
  if (r === 'Necesita Capital') return 'rosa'
  return 'gris'
}
export function nivelTone(n?: string | null): Tone {
  if (n?.includes('1')) return 'violeta'
  if (n?.includes('2')) return 'cian'
  return 'ambar'
}

export function Chip({ tone = 'gris', children }: { tone?: Tone; children: ReactNode }) {
  const t = TONOS[tone]
  return <span className="chip" style={{ background: t.bg, color: t.c }}>{children}</span>
}

export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div className="inline-flex rounded-xl border border-white/[.06] bg-ink-950/60 p-1">
      {options.map(o => (
        <button key={o.value} onClick={() => onChange(o.value)}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${value === o.value ? 'bg-gradient-to-r from-violeta to-cian text-[#fff] shadow' : 'text-ink-300 hover:text-[#fff]'}`}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Vacio({ children }: { children: ReactNode }) {
  return <div className="grid place-items-center rounded-xl border border-dashed border-white/10 px-6 py-10 text-center text-sm text-ink-400">{children}</div>
}
