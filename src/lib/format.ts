const nf0 = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 })
const nf1 = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1, minimumFractionDigits: 1 })

/** Pesos colombianos en millones: 12.134.200.000 → "$12.134 M" */
export function millones(v: number | null | undefined, opts: { signo?: boolean } = {}) {
  if (v == null || Number.isNaN(v)) return '—'
  const m = v / 1e6
  const s = Math.abs(m) >= 100 ? nf0.format(Math.abs(m)) : nf1.format(Math.abs(m))
  const sign = m < 0 ? '−' : opts.signo && m > 0 ? '+' : ''
  return `${sign}$${s} M`
}
/** Compacto para ejes: 12.134 M → "12,1 mil M" */
export function compacto(v: number) {
  const m = v / 1e6
  if (Math.abs(m) >= 1000) return `${nf1.format(m / 1000)} mil M`
  return `${nf0.format(m)} M`
}
export const pct = (v: number | null | undefined, d = 0) =>
  v == null || !Number.isFinite(v) ? '—' : `${(v * 100).toLocaleString('es-CO', { maximumFractionDigits: d })}%`
export const veces = (v: number | null | undefined) =>
  v == null || !Number.isFinite(v) ? '—' : `${v.toLocaleString('es-CO', { maximumFractionDigits: 2 })}x`

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
export const mesCorto = (ym: string) => `${MESES[+ym.slice(5, 7) - 1]} ${ym.slice(2, 4)}`
