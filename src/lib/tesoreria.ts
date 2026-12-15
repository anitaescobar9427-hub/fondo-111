import { supabase } from './supabase'

export type Empresa = { id: string; nombre: string; sigla: string; orden: number; activa: boolean }
export type Cuenta = { id: string; empresa_id: string; banco: string; numero: string | null; activa: boolean; principal: boolean; orden: number; alias: string[] }
export type Aprobador = { empresa_id: string; email: string; nombre: string | null }
export type Saldo = { cuenta_id: string; semana: string; saldo: number; nota: string | null; registrado_por: string | null }
export type Estado = 'pendiente' | 'aprobado' | 'pagado' | 'aplazado' | 'rechazado'
export type Movimiento = {
  id: number; empresa_id: string; cuenta_id: string | null; tipo: 'egreso' | 'ingreso'; fecha: string
  detalle: string; centro_costo: string | null; concepto: string | null; valor: number; estado: Estado
  observacion: string | null; origen: string; recurrente_id: number | null
  decidido_por: string | null; decidido_en: string | null; pagado_en: string | null
}
export type Ejecutado = {
  id: number; empresa_id: string | null; cuenta_id: string | null; banco_texto: string | null; fecha: string; descripcion: string | null
  centro_costo: string | null; concepto: string | null; valor: number; nota: string | null; movimiento_id: number | null
}
export type Tesoreria = { empresas: Empresa[]; cuentas: Cuenta[]; aprobadores: Aprobador[]; saldos: Saldo[]; movimientos: Movimiento[]; ejecutados: Ejecutado[]; email: string; rol: string | null }

export async function cargarTesoreria(): Promise<Tesoreria> {
  const sb = supabase!
  const [{ data: u }, e, c, a, s, m, x] = await Promise.all([
    sb.auth.getUser(),
    sb.from('empresas').select('*').order('orden'),
    sb.from('cuentas').select('*').order('orden'),
    sb.from('aprobadores').select('*'),
    sb.from('saldos').select('*'),
    sb.from('movimientos').select('*').order('fecha').limit(5000),
    sb.from('ejecutados').select('id,empresa_id,cuenta_id,banco_texto,fecha,descripcion,centro_costo,concepto,valor,nota,movimiento_id').order('fecha').limit(20000),
  ])
  for (const r of [e, c, a, s, m, x]) if (r.error) throw r.error
  const email = u.user?.email ?? ''
  const { data: mi } = await sb.from('miembros').select('rol').eq('user_id', u.user?.id ?? '').maybeSingle()
  return {
    empresas: e.data!, cuentas: c.data!, aprobadores: a.data!,
    saldos: s.data!.map(x => ({ ...x, saldo: +x.saldo })),
    movimientos: m.data!.map(r => ({ ...r, valor: +r.valor })),
    ejecutados: x.data!.map(r => ({ ...r, valor: +r.valor })),
    email, rol: (mi as { rol?: string } | null)?.rol ?? null,
  }
}

/* ---------- Fechas (siempre YYYY-MM-DD, sin husos horarios) ---------- */
const toD = (s: string) => new Date(s + 'T00:00:00Z')
const toS = (d: Date) => d.toISOString().slice(0, 10)
export const sumarDias = (s: string, n: number) => { const d = toD(s); d.setUTCDate(d.getUTCDate() + n); return toS(d) }
export const lunes = (s: string) => { const d = toD(s); const w = (d.getUTCDay() + 6) % 7; return sumarDias(s, -w) }
export const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
export const fechaCorta = (s: string) => `${+s.slice(8, 10)} ${MES[+s.slice(5, 7) - 1]}`
export const fechaLarga = (s: string) => `${fechaCorta(s)} ${s.slice(0, 4)}`
export const etiquetaSemana = (lun: string) => `${fechaCorta(lun)} – ${fechaCorta(sumarDias(lun, 6))}`
export const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']

const nf = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 })
export const pesos = (v: number | null | undefined, signo = false) =>
  v == null || Number.isNaN(v) ? '—' : `${v < 0 ? '−' : signo && v > 0 ? '+' : ''}$${nf.format(Math.abs(v))}`

/* ---------- Proyección semanal ---------- */
export const ABIERTO: Estado[] = ['pendiente', 'aprobado', 'aplazado']
const cuentaDe = (m: Movimiento, t: Pick<Tesoreria, 'cuentas'>) =>
  m.cuenta_id ?? t.cuentas.find(c => c.empresa_id === m.empresa_id && c.principal)?.id ?? t.cuentas.find(c => c.empresa_id === m.empresa_id)?.id ?? null

/** Semana en la que cuenta un pago: lo vencido y sin pagar se arrastra a la semana actual. */
export function semanaDe(m: Movimiento, lunesHoy: string) {
  const w = lunes(m.fecha)
  return ABIERTO.includes(m.estado) && w < lunesHoy ? lunesHoy : w
}
export const vencido = (m: Movimiento, lunesHoy: string) => ABIERTO.includes(m.estado) && m.fecha < lunesHoy

export type FilaSemana = { semana: string; inicial: number; real: boolean; ingresos: number; egresos: number; final: number; porAprobar: number; sinSaldo: boolean }

/**
 * Para cada cuenta: la caja inicial de una semana es el saldo real registrado ese lunes;
 * si no hay, es la caja final proyectada de la semana anterior. Final = inicial + ingresos − egresos (sin rechazados).
 */
export function proyectar(t: Tesoreria, cuentas: Cuenta[], desde: string, semanas: number, lunesHoy: string) {
  const ids = new Set(cuentas.map(c => c.id))
  const saldos = t.saldos.filter(s => ids.has(s.cuenta_id))
  const movs = t.movimientos.filter(m => m.estado !== 'rechazado').map(m => ({ m, c: cuentaDe(m, t), w: semanaDe(m, lunesHoy) })).filter(x => x.c && ids.has(x.c))
  // Arrancar en el primer saldo real anterior a la ventana (o en la ventana misma)
  const previos = saldos.map(s => s.semana).filter(s => s <= desde).sort()
  const inicio = previos.length ? previos[previos.length - 1] : desde
  const porCuenta = new Map<string, FilaSemana[]>()
  for (const c of cuentas) {
    const filas: FilaSemana[] = []
    let prev: number | null = null
    for (let w = inicio; w <= sumarDias(desde, 7 * (semanas - 1)); w = sumarDias(w, 7)) {
      const s = saldos.find(x => x.cuenta_id === c.id && x.semana === w)
      const mw = movs.filter(x => x.c === c.id && x.w === w)
      const ingresos = mw.filter(x => x.m.tipo === 'ingreso').reduce((a, x) => a + x.m.valor, 0)
      const egresos = mw.filter(x => x.m.tipo === 'egreso').reduce((a, x) => a + x.m.valor, 0)
      const porAprobar = mw.filter(x => x.m.tipo === 'egreso' && (x.m.estado === 'pendiente' || x.m.estado === 'aplazado')).reduce((a, x) => a + x.m.valor, 0)
      const inicial: number = s ? s.saldo : prev ?? 0
      const final: number = inicial + ingresos - egresos
      filas.push({ semana: w, inicial, real: !!s, ingresos, egresos, final, porAprobar, sinSaldo: !s && prev === null })
      prev = final
    }
    porCuenta.set(c.id, filas.filter(f => f.semana >= desde))
  }
  const total: FilaSemana[] = []
  for (let i = 0; i < semanas; i++) {
    const fs = cuentas.map(c => porCuenta.get(c.id)![i]).filter(Boolean)
    const w = sumarDias(desde, 7 * i)
    total.push({
      semana: w,
      inicial: fs.reduce((a, f) => a + f.inicial, 0),
      real: fs.length > 0 && fs.every(f => f.real || f.sinSaldo) && fs.some(f => f.real),
      ingresos: fs.reduce((a, f) => a + f.ingresos, 0),
      egresos: fs.reduce((a, f) => a + f.egresos, 0),
      final: fs.reduce((a, f) => a + f.final, 0),
      porAprobar: fs.reduce((a, f) => a + f.porAprobar, 0),
      sinSaldo: fs.every(f => f.sinSaldo),
    })
  }
  return { total, porCuenta }
}

/* ---------- Importar el archivo de pendientes ---------- */
const MESES_ES: Record<string, number> = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12 }
const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

/** Entiende fechas de Excel, "20 de noviembre de 2026", "13 nov", "04/12/2026". Sin año → el año de referencia. */
export function leerFecha(v: unknown, anio: number): string | null {
  if (v instanceof Date && !Number.isNaN(+v)) return toS(new Date(Date.UTC(v.getUTCFullYear(), v.getUTCMonth(), v.getUTCDate())))
  if (typeof v === 'number' && v > 20000 && v < 80000) return sumarDias('1899-12-30', Math.floor(v))
  if (typeof v !== 'string') return null
  const s = sinTildes(v)
  let m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/)
  if (m) { const y = +m[3] < 100 ? 2000 + +m[3] : +m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return `${m[1]}-${m[2]}-${m[3]}`
  m = s.match(/(\d{1,2})\s*(?:de\s+)?([a-z]{3})[a-z]*\.?(?:\s*(?:de|del)?\s*(\d{4}))?/)
  if (m && MESES_ES[m[2]]) return `${m[3] ?? anio}-${String(MESES_ES[m[2]]).padStart(2, '0')}-${m[1].padStart(2, '0')}`
  return null
}
export function leerValor(v: unknown): number | null {
  if (typeof v === 'number') return v
  if (typeof v !== 'string') return null
  let s = v.replace(/[$\s]/g, '')
  if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.') // 468.706,53
  else s = s.replace(/[.,](?=\d{3}(\D|$))/g, '')
  const n = parseFloat(s)
  return Number.isFinite(n) ? n : null
}

export type FilaImport = { fecha: string | null; detalle: string; centro_costo: string | null; concepto: string | null; valor: number | null; observacion: string | null; fechaTexto: string; duplicado?: boolean }

/** Busca la fila de títulos (FECHA… VALOR…) y lee las filas siguientes. */
export function leerPendientes(rows: unknown[][], anio: number): FilaImport[] {
  const norm = (x: unknown) => sinTildes(String(x ?? ''))
  const h = rows.findIndex(r => r.some(c => norm(c).includes('fecha')) && r.some(c => norm(c).includes('valor')))
  if (h < 0) throw new Error('No encontré la fila de títulos (debe tener columnas FECHA y VALOR).')
  const t = rows[h].map(norm)
  const col = (...k: string[]) => t.findIndex(x => k.some(y => x.includes(y)))
  const cF = col('fecha'), cD = col('detalle', 'descripcion'), cC = col('centro'), cK = col('concepto'), cV = col('valor'), cO = col('observ')
  const out: FilaImport[] = []
  for (const r of rows.slice(h + 1)) {
    const detalle = String(r[cD] ?? '').trim()
    const valor = leerValor(r[cV])
    if (!detalle && valor == null) continue
    if (/^total/i.test(detalle)) continue
    out.push({
      fecha: leerFecha(r[cF], anio), fechaTexto: r[cF] instanceof Date ? toS(r[cF] as Date) : String(r[cF] ?? ''),
      detalle, valor,
      centro_costo: cC >= 0 ? String(r[cC] ?? '').trim() || null : null,
      concepto: cK >= 0 ? String(r[cK] ?? '').trim() || null : null,
      observacion: cO >= 0 ? String(r[cO] ?? '').trim() || null : null,
    })
  }
  return out
}

/* ---------- Archivo diario de lo ejecutado (hoja BASE DE DATOS) ---------- */
export const normBanco = (s: unknown) => String(s ?? '').trim().toUpperCase().replace(/\s+/g, ' ')
export type FilaEjecutado = Omit<Ejecutado, 'id' | 'movimiento_id'> & { clave: string; duplicado?: boolean }
export const claveEjecutado = (e: { empresa_id: string | null; fecha: string; descripcion: string | null; valor: number }) =>
  `${e.empresa_id}|${e.fecha}|${normBanco(e.descripcion)}|${Math.round(e.valor * 100)}`

/** Lee las filas del archivo de ejecutado: FECHA, DESCRIPCION, CENTRO DE COSTOS, CONCEPTO, VALOR, [REEMBOLSO], CAJA-BANCO, INGRESO O EGRESO. */
export function leerEjecutado(rows: unknown[][], empresa: string, cuentas: Cuenta[]): FilaEjecutado[] {
  const t = (rows[0] ?? []).map(c => sinTildes(String(c ?? '')))
  const ix = (k: string) => t.findIndex(x => x.includes(k))
  const cF = ix('fecha'), cD = ix('descrip'), cC = ix('centro'), cK = ix('concepto'), cV = ix('valor'), cB = ix('caja'), cT = ix('ingreso')
  if (cF < 0 || cV < 0 || cB < 0) throw new Error('La hoja no tiene las columnas FECHA, VALOR y CAJA-BANCO en la primera fila.')
  const alias = new Map<string, string>()
  for (const c of cuentas.filter(c => c.empresa_id === empresa)) for (const a of c.alias ?? []) alias.set(normBanco(a), c.id)
  const out: FilaEjecutado[] = []
  for (const r of rows.slice(1)) {
    const v = r[cV]
    if (typeof v !== 'number' || v === 0) continue
    let banco = r[cB], tipo = r[cT]
    if (['EGRESO', 'INGRESO'].includes(normBanco(banco))) { tipo = banco; banco = typeof r[cB - 1] === 'string' ? r[cB - 1] : null }
    const notas: string[] = []
    let fecha = leerFecha(r[cF], new Date().getFullYear())
    if (!fecha && typeof r[cF] === 'string') {
      const m = (r[cF] as string).match(/^(\d{1,2})\/(\d{2})\d?\/(\d{4})/)
      if (m) { fecha = `${m[3]}-${m[2]}-${m[1].padStart(2, '0')}`; notas.push(`fecha corregida de "${r[cF]}"`) }
    }
    if (!fecha) continue
    if (+fecha.slice(0, 4) > new Date().getFullYear() + 1) { notas.push(`fecha corregida de ${fecha}`); fecha = `${new Date().getFullYear()}${fecha.slice(4)}` }
    const extra = r.slice(Math.max(cB, cT) + 1).filter(x => x !== null && x !== undefined && x !== '').map(String)
    if (extra.length) notas.push('revisión: ' + extra.join(' / '))
    if (!tipo) notas.push('sin tipo: se tomó como egreso')
    const cuenta = banco ? alias.get(normBanco(banco)) ?? null : null
    if (banco && !cuenta) notas.push('banco no reconocido')
    const fila = {
      empresa_id: empresa, cuenta_id: cuenta, banco_texto: banco ? String(banco) : null, fecha,
      descripcion: String(r[cD] ?? '').trim() || null, centro_costo: cC >= 0 && r[cC] ? String(r[cC]).trim() : null,
      concepto: cK >= 0 && r[cK] ? String(r[cK]).trim() : null,
      valor: Math.round((normBanco(tipo) === 'INGRESO' ? 1 : -1) * v * 100) / 100, nota: notas.join('; ') || null,
    }
    out.push({ ...fila, clave: claveEjecutado(fila) })
  }
  return out
}
