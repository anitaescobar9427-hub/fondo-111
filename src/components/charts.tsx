import { ResponsiveContainer, Tooltip } from 'recharts'
import type { ReactElement } from 'react'
import { millones } from '../lib/format'

export const ejes = {
  tick: { fill: '#7d87b3', fontSize: 11 },
  axisLine: false as const,
  tickLine: false as const,
}
export const grid = { stroke: 'rgba(255,255,255,.06)', vertical: false }

type TipPayload = { name?: string; value?: number; color?: string; dataKey?: string; payload?: Record<string, unknown> }
export function Tip({ active, payload, label }: { active?: boolean; payload?: TipPayload[]; label?: string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-white/10 bg-ink-850/95 px-3 py-2 text-xs shadow-2xl backdrop-blur">
      {label && <div className="mb-1 font-semibold text-white">{label}</div>}
      {payload.filter(p => p.value !== undefined && p.value !== null).map(p => (
        <div key={String(p.dataKey) + p.name} className="flex items-center justify-between gap-6">
          <span className="flex items-center gap-1.5 text-ink-300"><i className="inline-block h-2 w-2 rounded-full" style={{ background: p.color }} />{p.name}</span>
          <span className="num font-semibold text-white">{millones(p.value as number)}</span>
        </div>
      ))}
    </div>
  )
}
export const tooltip = <Tooltip content={<Tip />} cursor={{ fill: 'rgba(139,92,246,.08)' }} />

export function Chart({ h = 280, children }: { h?: number; children: ReactElement }) {
  return <div style={{ height: h }}><ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer></div>
}
