import seed from '@seed'
import { supabase } from './supabase'
import type { Centro, Deuda, Entidad, FondoData, Relacion, SerieKey } from './types'

/** La Matriz reinicia el "Flujo Acumulado" cada año en varias pestañas; aquí se recalcula como acumulado continuo. */
export function normalizar(d: FondoData): FondoData {
  for (const c of d.centros) {
    let acc = 0
    c.series.flujo_acumulado = d.meses.map((_, i) => (acc += c.series.flujo_libre?.[i] || 0))
  }
  return d
}

export const embebido = (): FondoData | null => {
  const s = seed as Partial<FondoData> & { vacio?: boolean }
  return __EMBEDDED__ && !s.vacio ? normalizar(s as FondoData) : null
}

/** Lee todo el fondo desde Supabase (requiere sesión; RLS filtra por miembros). */
export async function cargarDesdeSupabase(): Promise<FondoData> {
  if (!supabase) throw new Error('Supabase no está configurado')
  const [conf, centros, flujos, balance, lineas, deudas, entidades, relaciones] = await Promise.all([
    supabase.from('configuracion').select('*').single(),
    supabase.from('centros').select('*').order('orden'),
    supabase.from('flujos').select('centro_id,periodo,escenario,concepto,valor').limit(100000),
    supabase.from('balance').select('centro_id,concepto,valor,orden').order('orden'),
    supabase.from('lineas_ingreso').select('centro_id,concepto,periodo,valor').limit(100000),
    supabase.from('deudas').select('*'),
    supabase.from('entidades').select('*'),
    supabase.from('relaciones').select('*'),
  ])
  for (const r of [conf, centros, flujos, balance, lineas, deudas, entidades, relaciones]) if (r.error) throw r.error
  const c0 = conf.data as { corte: string; fuente: string; mes_inicio: string; n_meses: number; carpeta_raiz: string }
  const meses = Array.from({ length: c0.n_meses }, (_, i) => {
    const y = +c0.mes_inicio.slice(0, 4) + Math.floor((+c0.mes_inicio.slice(5, 7) - 1 + i) / 12)
    const m = ((+c0.mes_inicio.slice(5, 7) - 1 + i) % 12) + 1
    return `${y}-${String(m).padStart(2, '0')}`
  })
  const idx = new Map(meses.map((m, i) => [m, i]))
  const byId = new Map<string, Centro>()
  for (const c of centros.data as Record<string, unknown>[]) {
    byId.set(c.id as string, { ...(c as unknown as Centro), series: {}, real: {}, lineas_ingreso: [], balance: [] })
  }
  for (const f of flujos.data as { centro_id: string; periodo: string; escenario: string; concepto: SerieKey; valor: number }[]) {
    const c = byId.get(f.centro_id); const i = idx.get(f.periodo.slice(0, 7)); if (!c || i == null) continue
    const tgt = f.escenario === 'real' ? (c.real ||= {}) : c.series
    const arr = (tgt[f.concepto] ||= new Array(meses.length).fill(f.escenario === 'real' ? null : 0)) as (number | null)[]
    arr[i] = Number(f.valor)
  }
  for (const b of balance.data as { centro_id: string; concepto: string; valor: number }[]) byId.get(b.centro_id)?.balance.push({ concepto: b.concepto, valor: Number(b.valor) })
  const lmap = new Map<string, { concepto: string; valores: number[] }>()
  for (const l of lineas.data as { centro_id: string; concepto: string; periodo: string; valor: number }[]) {
    const k = l.centro_id + '|' + l.concepto
    if (!lmap.has(k)) { const o = { concepto: l.concepto, valores: new Array(meses.length).fill(0) }; lmap.set(k, o); byId.get(l.centro_id)?.lineas_ingreso.push(o) }
    const i = idx.get(l.periodo.slice(0, 7)); if (i != null) lmap.get(k)!.valores[i] = Number(l.valor)
  }
  return normalizar({
    corte: c0.corte, fuente: c0.fuente, meses, carpeta_raiz: c0.carpeta_raiz,
    centros: [...byId.values()],
    deudas: (deudas.data as Record<string, unknown>[]).map(d => ({ ...(d as unknown as Deuda), centro: d.centro_id as string, monto: Number(d.monto), saldo: Number(d.saldo) })),
    entidades: entidades.data as Entidad[],
    relaciones: relaciones.data as Relacion[],
  })
}
