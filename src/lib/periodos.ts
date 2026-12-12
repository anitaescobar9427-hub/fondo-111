import type { Centro, SerieKey } from './types'

export type Periodo = 'semanal' | 'mensual' | 'trimestral' | 'anual'
export interface Punto { label: string; key: string; [serie: string]: number | string }

const sum = (a: number[]) => a.reduce((s, x) => s + (x || 0), 0)
const MES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']

/** Suma varias series mensuales de varios centros. */
export function sumarSeries(centros: Centro[], key: SerieKey, n: number) {
  const out = new Array(n).fill(0)
  for (const c of centros) (c.series[key] || []).forEach((v, i) => (out[i] += v || 0))
  return out
}

/**
 * Agrupa series mensuales al periodo pedido.
 * Semanal: la Matriz es mensual, así que cada mes se reparte en sus semanas ISO (lunes) en proporción a los días.
 * Es una estimación hasta que se carguen movimientos reales por fecha.
 */
export function agrupar(meses: string[], series: Record<string, number[]>, periodo: Periodo, desde = 0, hasta = meses.length): Punto[] {
  const keys = Object.keys(series)
  if (periodo === 'mensual') {
    return meses.slice(desde, hasta).map((ym, j) => {
      const i = desde + j
      const p: Punto = { key: ym, label: `${MES[+ym.slice(5) - 1]} ${ym.slice(2, 4)}` }
      keys.forEach(k => (p[k] = series[k][i] || 0))
      return p
    })
  }
  if (periodo === 'trimestral' || periodo === 'anual') {
    const map = new Map<string, Punto>()
    for (let i = desde; i < hasta; i++) {
      const ym = meses[i]; const y = ym.slice(0, 4); const q = Math.floor((+ym.slice(5) - 1) / 3) + 1
      const k = periodo === 'anual' ? y : `${y}-T${q}`
      if (!map.has(k)) { const p: Punto = { key: k, label: periodo === 'anual' ? y : `T${q} ${y.slice(2)}` }; keys.forEach(s => (p[s] = 0)); map.set(k, p) }
      const p = map.get(k)!
      keys.forEach(s => ((p[s] as number) += series[s][i] || 0))
    }
    return [...map.values()]
  }
  // semanal
  const out = new Map<string, Punto>()
  for (let i = desde; i < hasta; i++) {
    const ym = meses[i]; const y = +ym.slice(0, 4); const m = +ym.slice(5) - 1
    const dias = new Date(y, m + 1, 0).getDate()
    for (let d = 1; d <= dias; d++) {
      const f = new Date(y, m, d); const lunes = new Date(f); lunes.setDate(d - ((f.getDay() + 6) % 7))
      const k = lunes.toISOString().slice(0, 10)
      if (!out.has(k)) { const p: Punto = { key: k, label: `${lunes.getDate()} ${MES[lunes.getMonth()]}` }; keys.forEach(s => (p[s] = 0)); out.set(k, p) }
      const p = out.get(k)!
      keys.forEach(s => ((p[s] as number) += (series[s][i] || 0) / dias))
    }
  }
  return [...out.values()]
}

export const total = sum

/** Primer mes (índice) desde el cual el acumulado queda >= 0 de forma sostenida, si estuvo negativo antes. */
export function mesEquilibrio(acum: number[]): number | null {
  let neg = false
  for (let i = 0; i < acum.length; i++) {
    if (acum[i] < 0) neg = true
    if (neg && acum.slice(i).every(v => v >= 0)) return i
  }
  return null
}
/** Peor punto del acumulado = necesidad máxima de caja. */
export const necesidadMaxima = (acum: number[]) => Math.min(0, ...acum)

/** Índice del mes actual dentro de la serie (dic 2026 → 11). */
export function indiceHoy(meses: string[], hoy = new Date()) {
  const ym = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`
  const i = meses.indexOf(ym)
  return i < 0 ? 0 : i
}
