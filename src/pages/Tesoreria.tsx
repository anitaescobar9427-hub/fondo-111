import { useCallback, useEffect, useMemo, useState } from 'react'
import { Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, XAxis, YAxis } from 'recharts'
import { AlertTriangle, ArrowDownRight, Banknote, Check, CheckCircle2, ChevronLeft, ChevronRight, Clock, FileCheck2, FileSpreadsheet, Pencil, Plus, Repeat, ShieldCheck, Trash2, Wallet, X as XIcon } from 'lucide-react'
import { PageHeader } from '../components/Layout'
import { Card, Chip, Kpi, Segmented, Vacio, type Tone } from '../components/ui'
import { Chart, ejes, grid, tooltip } from '../components/charts'
import { compacto } from '../lib/format'
import { supabase } from '../lib/supabase'
import {
  ABIERTO, DIAS, cargarTesoreria, etiquetaSemana, fechaCorta, fechaLarga, hoy, lunes, pesos, proyectar, semanaDe, sumarDias, vencido,
  type Cuenta, type Estado, type Movimiento, type Tesoreria as T,
} from '../lib/tesoreria'
import ImportarExcel from '../components/ImportarExcel'
import ImportarEjecutado from '../components/ImportarEjecutado'

const ESTADO: Record<Estado, { label: string; tone: Tone }> = {
  pendiente: { label: 'Por aprobar', tone: 'ambar' },
  aprobado: { label: 'Aprobado', tone: 'cielo' },
  pagado: { label: 'Pagado', tone: 'esmeralda' },
  aplazado: { label: 'Aplazado', tone: 'fucsia' },
  rechazado: { label: 'Rechazado', tone: 'rosa' },
}
const SEMANAS = 12

export default function Tesoreria({ local }: { local?: boolean }) {
  const [t, setT] = useState<T | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [emp, setEmp] = useState<string>('todas')
  const lunesHoy = lunes(hoy())
  const [sem, setSem] = useState(lunesHoy)
  const [editando, setEditando] = useState<Partial<Movimiento> | null>(null)
  const [importar, setImportar] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)

  const cargar = useCallback(() => {
    cargarTesoreria().then(setT).catch(e => setErr(e.message ?? String(e)))
  }, [])
  useEffect(() => {
    if (local || !supabase) return
    // Mantiene creadas las ocurrencias de los pagos recurrentes para las semanas visibles
    supabase.rpc('generar_recurrentes', { p_hasta: sumarDias(lunesHoy, 7 * 20) }).then(() => cargar())
  }, [local, cargar, lunesHoy])

  if (local || !supabase) return (
    <div><PageHeader eyebrow="Tesorería" title="Cajas y programación de pagos" />
      <Vacio>La tesorería vive en la base de datos en la nube: ábrela desde la app publicada, con tu usuario.</Vacio></div>
  )
  if (err) return <Vacio>No pudimos leer la tesorería: {err}</Vacio>
  if (!t) return <Vacio>Cargando la tesorería…</Vacio>
  return <Vista t={t} emp={emp} setEmp={setEmp} sem={sem} setSem={setSem} lunesHoy={lunesHoy} recargar={cargar}
    editando={editando} setEditando={setEditando} importar={importar} setImportar={setImportar} aviso={aviso} setAviso={setAviso} />
}

type VistaProps = {
  t: T; emp: string; setEmp: (s: string) => void; sem: string; setSem: (s: string) => void; lunesHoy: string; recargar: () => void
  editando: Partial<Movimiento> | null; setEditando: (m: Partial<Movimiento> | null) => void
  importar: boolean; setImportar: (b: boolean) => void; aviso: string | null; setAviso: (s: string | null) => void
}

export function Vista({ t, emp, setEmp, sem, setSem, lunesHoy, recargar, editando, setEditando, importar, setImportar, aviso, setAviso }: VistaProps) {
  const sb = supabase!
  const [cargarEj, setCargarEj] = useState(false)
  const empresas = t.empresas.filter(e => e.activa)
  const puedeEditar = t.rol === 'admin' || t.rol === 'editor'
  const esAprobador = (e: string) => t.aprobadores.some(a => a.empresa_id === e && a.email.toLowerCase() === t.email.toLowerCase())
  const cuentas = useMemo(() => t.cuentas.filter(c => (emp === 'todas' ? t.empresas.find(e => e.id === c.empresa_id)?.activa : c.empresa_id === emp)), [t, emp])
  const empresaDe = (id: string) => t.empresas.find(e => e.id === id)
  const cuentaNombre = (id: string | null) => { const c = t.cuentas.find(x => x.id === id); return c ? c.banco : '—' }

  const proy = useMemo(() => proyectar(t, cuentas, sem, SEMANAS, lunesHoy), [t, cuentas, sem, lunesHoy])
  const s0 = proy.total[0]
  const movsSemana = useMemo(() => t.movimientos
    .filter(m => (emp === 'todas' || m.empresa_id === emp) && semanaDe(m, lunesHoy) === sem)
    .sort((a, b) => (vencido(b, lunesHoy) ? 1 : 0) - (vencido(a, lunesHoy) ? 1 : 0) || a.fecha.localeCompare(b.fecha) || a.id - b.id), [t, emp, sem, lunesHoy])
  const vencidos = movsSemana.filter(m => vencido(m, lunesHoy))
  const porAprobar = movsSemana.filter(m => m.tipo === 'egreso' && (m.estado === 'pendiente' || m.estado === 'aplazado'))
  const minimo = Math.min(...proy.total.map(f => f.final))

  const accion = async (p: PromiseLike<{ error: { message: string } | null }>, ok: string) => {
    const { error } = await p
    setAviso(error ? `No se pudo: ${error.message}` : ok)
    recargar()
  }
  const cambiarEstado = (m: Movimiento, estado: Estado) => accion(sb.from('movimientos').update({ estado }).eq('id', m.id), `“${m.detalle.slice(0, 40)}” quedó ${ESTADO[estado].label.toLowerCase()}.`)
  const aplazar = (m: Movimiento) => {
    const nueva = sumarDias(m.fecha < lunesHoy ? lunesHoy : m.fecha, 7)
    return accion(sb.from('movimientos').update({ estado: 'aplazado', fecha: nueva }).eq('id', m.id), `Aplazado para el ${fechaLarga(nueva)}.`)
  }
  const borrar = (m: Movimiento) => { if (window.confirm(`¿Borrar “${m.detalle}”?`)) accion(sb.from('movimientos').delete().eq('id', m.id), 'Pago borrado.') }
  const guardarSaldo = (c: Cuenta, v: number | null) => v == null
    ? accion(sb.from('saldos').delete().eq('cuenta_id', c.id).eq('semana', sem), `Se quitó el saldo real de ${c.banco}.`)
    : accion(sb.from('saldos').upsert({ cuenta_id: c.id, semana: sem, saldo: v }), `Saldo real de ${c.banco} al ${fechaLarga(sem)} guardado.`)

  const ids = new Set(cuentas.map(c => c.id))
  const ejDe = (w: string) => t.ejecutados.filter(x => (emp === 'todas' ? t.empresas.find(e => e.id === x.empresa_id)?.activa : x.empresa_id === emp) && x.fecha >= w && x.fecha <= sumarDias(w, 6) && (!x.cuenta_id || ids.has(x.cuenta_id)))
  const salidasReales = (w: string) => -ejDe(w).filter(x => x.valor < 0).reduce((a, x) => a + x.valor, 0)
  const ejSemana = ejDe(sem).sort((a, b) => b.fecha.localeCompare(a.fecha) || a.valor - b.valor)
  const chart = proy.total.map(f => ({ label: fechaCorta(f.semana), Egresos: -f.egresos, Ingresos: f.ingresos, 'Caja final': f.final }))

  return (
    <div>
      <PageHeader eyebrow="Tesorería" title="Cajas y programación de pagos"
        right={<div className="flex flex-wrap items-center gap-2">
          {puedeEditar && <button className="btn" onClick={() => setCargarEj(true)}><FileCheck2 size={15} /> Cargar ejecutado</button>}
          {puedeEditar && <button className="btn" onClick={() => setImportar(true)}><FileSpreadsheet size={15} /> Importar pendientes</button>}
          {puedeEditar && <button className="btn btn-pri" onClick={() => setEditando({ fecha: sem < lunesHoy ? lunesHoy : sem, tipo: 'egreso', empresa_id: emp === 'todas' ? empresas[0]?.id : emp })}><Plus size={15} /> Nuevo pago</button>}
        </div>}>
        Cada lunes se registra la caja real de cada banco y se programan los pagos de la semana. Lo vencido sin pagar pasa a la semana actual. Las semanas siguientes parten de la caja final proyectada.
      </PageHeader>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Segmented value={emp} onChange={setEmp} options={[{ value: 'todas', label: 'Todas' }, ...empresas.map(e => ({ value: e.id, label: e.sigla }))]} />
        <div className="flex items-center gap-2">
          <button className="btn px-2" onClick={() => setSem(sumarDias(sem, -7))} aria-label="Semana anterior"><ChevronLeft size={16} /></button>
          <div className="min-w-[190px] text-center">
            <div className="text-sm font-bold text-white">Semana del {etiquetaSemana(sem)}</div>
            <div className="text-[11px] text-ink-400">{sem === lunesHoy ? 'Semana actual' : sem < lunesHoy ? 'Semana pasada' : 'Semana futura'} · {sem.slice(0, 4)}</div>
          </div>
          <button className="btn px-2" onClick={() => setSem(sumarDias(sem, 7))} aria-label="Semana siguiente"><ChevronRight size={16} /></button>
          {sem !== lunesHoy && <button className="btn" onClick={() => setSem(lunesHoy)}>Hoy</button>}
        </div>
      </div>

      {aviso && <div className="mb-4 flex items-center justify-between rounded-xl border border-cian/30 bg-cian/10 px-4 py-2 text-sm text-cian">{aviso}<button onClick={() => setAviso(null)}><XIcon size={14} /></button></div>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Caja inicial" icon={Wallet} tone="cian" value={pesos(s0?.inicial)} hint={s0?.real ? 'Saldo real registrado' : s0?.sinSaldo ? 'Falta registrar el saldo real' : 'Proyectada desde la semana anterior'} trend={s0?.sinSaldo ? 'down' : null} />
        <Kpi label="Pagos de la semana" icon={ArrowDownRight} tone="rosa" value={pesos(s0?.egresos)} hint={`${movsSemana.filter(m => m.tipo === 'egreso' && m.estado !== 'rechazado').length} pagos${vencidos.length ? `, ${vencidos.length} vencidos` : ''}`} />
        <Kpi label="Por aprobar" icon={ShieldCheck} tone="ambar" value={pesos(porAprobar.reduce((a, m) => a + m.valor, 0))} hint={`${porAprobar.length} pagos esperan aprobación`} />
        <Kpi label="Caja final proyectada" icon={Banknote} tone={s0 && s0.final < 0 ? 'rosa' : 'esmeralda'} value={pesos(s0?.final)} hint={s0 && s0.final < 0 ? 'Faltaría caja esta semana' : s0?.ingresos ? `Incluye ${pesos(s0.ingresos)} de ingresos` : 'Sin ingresos programados'} trend={s0 && s0.final < 0 ? 'down' : null} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_380px]">
        <Card title={`Próximas ${SEMANAS} semanas`} subtitle="Pagos e ingresos programados (barras) y caja final proyectada (línea)"
          right={minimo < 0 ? <Chip tone="rosa">La caja baja de cero</Chip> : <Chip tone="esmeralda">Caja positiva</Chip>}>
          <Chart h={280}>
            <ComposedChart data={chart} stackOffset="sign" margin={{ left: 8, right: 8 }}>
              <CartesianGrid {...grid} />
              <XAxis dataKey="label" {...ejes} />
              <YAxis {...ejes} tickFormatter={compacto} width={64} />
              <ReferenceLine y={0} stroke="rgba(255,255,255,.25)" />
              {tooltip}
              <Bar dataKey="Ingresos" stackId="m" fill="#34d399" radius={[6, 6, 0, 0]} />
              <Bar dataKey="Egresos" stackId="m" fill="#fb7185" radius={[0, 0, 6, 6]} />
              <Line dataKey="Caja final" type="monotone" stroke="#22d3ee" strokeWidth={2.5} dot={{ r: 3 }} />
            </ComposedChart>
          </Chart>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-xs">
              <thead><tr className="text-left text-ink-400">{['Semana', 'Caja inicial', 'Ingresos', 'Pagos programados', 'Caja final', 'Salidas reales'].map(h => <th key={h} className="py-1.5 pr-3 font-semibold">{h}</th>)}</tr></thead>
              <tbody>{proy.total.map(f => (
                <tr key={f.semana} onClick={() => setSem(f.semana)} className={`cursor-pointer border-t border-white/[.04] hover:bg-white/[.03] ${f.semana === sem ? 'text-white' : 'text-ink-300'}`}>
                  <td className="py-1.5 pr-3">{etiquetaSemana(f.semana)}</td>
                  <td className="num pr-3">{pesos(f.inicial)} {f.real && <span className="text-esmeralda">●</span>}</td>
                  <td className="num pr-3 text-esmeralda">{f.ingresos ? pesos(f.ingresos) : '—'}</td>
                  <td className="num pr-3 text-rosa">{f.egresos ? pesos(f.egresos) : '—'}</td>
                  <td className={`num pr-3 font-semibold ${f.final < 0 ? 'text-rosa' : ''}`}>{pesos(f.final)}</td>
                  <td className="num pr-3 text-ink-300">{f.semana <= lunesHoy ? pesos(salidasReales(f.semana)) : ''}</td>
                </tr>))}</tbody>
            </table>
            <div className="mt-1 text-[11px] text-ink-400"><span className="text-esmeralda">●</span> saldo real registrado ese lunes</div>
          </div>
        </Card>

        <Card title="Bancos" subtitle={`Saldo real al lunes ${fechaLarga(sem)}`}>
          <div className="space-y-4">
            {empresas.filter(e => emp === 'todas' || e.id === emp).map(e => {
              const cs = cuentas.filter(c => c.empresa_id === e.id)
              const aprob = t.aprobadores.filter(a => a.empresa_id === e.id)
              return (
                <div key={e.id}>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-ink-300">{e.sigla}</div>
                    <div className="text-[11px] text-ink-400">{aprob.length ? `Aprueba: ${[...new Set(aprob.map(a => a.nombre ?? a.email))].join(', ')}` : <span className="text-ambar">Sin aprobador asignado</span>}</div>
                  </div>
                  {cs.length === 0 && <div className="rounded-lg border border-dashed border-white/10 px-3 py-2 text-xs text-ink-400">Sin cuentas registradas</div>}
                  <div className="space-y-2">{cs.map(c => <CuentaFila key={c.id} c={c} fila={proy.porCuenta.get(c.id)?.[0]} saldoReal={t.saldos.find(s => s.cuenta_id === c.id && s.semana === sem)?.saldo ?? null} puede={puedeEditar} guardar={v => guardarSaldo(c, v)} />)}</div>
                </div>
              )
            })}
          </div>
        </Card>
      </div>

      <Card className="mt-4" title={`Pagos de la semana del ${etiquetaSemana(sem)}`}
        subtitle={vencidos.length ? `${vencidos.length} pagos vencidos sin pagar se trajeron a esta semana` : 'Ordenados por fecha de vencimiento'}>
        {movsSemana.length === 0 ? <Vacio>No hay pagos programados para esta semana.</Vacio> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-sm">
              <thead><tr className="text-left text-[11px] uppercase tracking-wider text-ink-400">
                {['Vence', 'Detalle', 'Centro de costo', 'Concepto', 'Empresa · banco', 'Valor', 'Estado', ''].map(h => <th key={h} className="px-2 py-2 font-semibold">{h}</th>)}
              </tr></thead>
              <tbody>{movsSemana.map(m => {
                const venc = vencido(m, lunesHoy)
                const apr = esAprobador(m.empresa_id)
                return (
                  <tr key={m.id} className={`border-t border-white/[.05] align-top ${m.estado === 'rechazado' ? 'opacity-45' : ''}`}>
                    <td className="whitespace-nowrap px-2 py-2.5">
                      <div className={venc ? 'font-semibold text-rosa' : 'text-white'}>{fechaCorta(m.fecha)}</div>
                      {venc && <div className="flex items-center gap-1 text-[10px] text-rosa"><AlertTriangle size={10} /> vencido</div>}
                    </td>
                    <td className="max-w-[340px] px-2 py-2.5">
                      <div className="text-white">{m.detalle}</div>
                      {m.observacion && <div className="mt-0.5 text-xs text-ink-400">{m.observacion}</div>}
                      <div className="mt-0.5 flex gap-2 text-[10px] text-ink-400">{m.recurrente_id && <span className="flex items-center gap-1"><Repeat size={10} /> recurrente</span>}{m.decidido_por && <span>{m.estado === 'rechazado' ? 'rechazó' : 'aprobó'} {m.decidido_por}</span>}</div>
                    </td>
                    <td className="px-2 py-2.5 text-xs text-ink-300">{m.centro_costo ?? '—'}</td>
                    <td className="px-2 py-2.5 text-xs text-ink-300">{m.concepto ?? '—'}</td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-xs text-ink-300">{empresaDe(m.empresa_id)?.sigla} · {cuentaNombre(m.cuenta_id)}</td>
                    <td className={`num whitespace-nowrap px-2 py-2.5 text-right font-semibold ${m.tipo === 'ingreso' ? 'text-esmeralda' : 'text-white'}`}>{m.tipo === 'ingreso' ? '+' : ''}{pesos(m.valor)}</td>
                    <td className="px-2 py-2.5"><Chip tone={ESTADO[m.estado].tone}>{m.tipo === 'ingreso' && m.estado === 'pagado' ? 'Recibido' : ESTADO[m.estado].label}</Chip></td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-right">
                      <div className="flex justify-end gap-1">
                        {apr && (m.estado === 'pendiente' || m.estado === 'aplazado') && <>
                          <button className="ico text-esmeralda" title="Aprobar" onClick={() => cambiarEstado(m, 'aprobado')}><Check size={15} /></button>
                          <button className="ico text-rosa" title="Rechazar" onClick={() => cambiarEstado(m, 'rechazado')}><XIcon size={15} /></button>
                        </>}
                        {puedeEditar && (m.estado === 'aprobado' || m.tipo === 'ingreso') && ABIERTO.includes(m.estado) && <button className="ico text-cian" title={m.tipo === 'ingreso' ? 'Marcar recibido' : 'Marcar pagado'} onClick={() => cambiarEstado(m, 'pagado')}><Banknote size={15} /></button>}
                        {(puedeEditar || apr) && ABIERTO.includes(m.estado) && <button className="ico text-fucsia" title="Aplazar una semana" onClick={() => aplazar(m)}><Clock size={15} /></button>}
                        {puedeEditar && <button className="ico" title="Editar" onClick={() => setEditando(m)}><Pencil size={14} /></button>}
                        {puedeEditar && <button className="ico" title="Borrar" onClick={() => borrar(m)}><Trash2 size={14} /></button>}
                      </div>
                    </td>
                  </tr>
                )
              })}</tbody>
              <tfoot><tr className="border-t border-white/10 text-sm">
                <td colSpan={5} className="px-2 py-2.5 text-right font-semibold text-ink-300">Total pagos de la semana (sin rechazados)</td>
                <td className="num px-2 py-2.5 text-right font-bold text-white">{pesos(movsSemana.filter(m => m.tipo === 'egreso' && m.estado !== 'rechazado').reduce((a, m) => a + m.valor, 0))}</td>
                <td colSpan={2} />
              </tr></tfoot>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs text-ink-400">Aprueban y rechazan solo los aprobadores de cada empresa. Si alguien cambia el valor, la fecha o el banco de un pago aprobado, vuelve a quedar por aprobar.</p>
      </Card>

      <Card className="mt-4" title={`Lo ejecutado en la semana del ${etiquetaSemana(sem)}`}
        subtitle="Según el archivo diario de pagos de cada empresa. Los que coinciden con un pago programado aparecen conciliados."
        right={<div className="flex gap-2"><Chip tone="rosa">Salidas {pesos(-ejSemana.filter(x => x.valor < 0).reduce((a, x) => a + x.valor, 0))}</Chip><Chip tone="esmeralda">Entradas {pesos(ejSemana.filter(x => x.valor > 0).reduce((a, x) => a + x.valor, 0))}</Chip></div>}>
        {ejSemana.length === 0 ? <Vacio>{sem > lunesHoy ? 'Semana futura: todavía no hay nada ejecutado.' : 'No hay movimientos ejecutados cargados para esta semana. Usa “Cargar ejecutado” con el archivo de base de datos de pagos.'}</Vacio> : (
          <div className="max-h-[480px] overflow-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead className="sticky top-0 bg-ink-900"><tr className="text-left text-[11px] uppercase tracking-wider text-ink-400">
                {['Fecha', 'Descripción', 'Centro de costo', 'Concepto', 'Empresa · banco', 'Valor', ''].map(h => <th key={h} className="px-2 py-2 font-semibold">{h}</th>)}
              </tr></thead>
              <tbody>{ejSemana.map(x => (
                <tr key={x.id} className="border-t border-white/[.05] align-top">
                  <td className="whitespace-nowrap px-2 py-2 text-white">{fechaCorta(x.fecha)}</td>
                  <td className="max-w-[360px] px-2 py-2 text-white">{x.descripcion}{x.nota && <div className="text-[11px] text-ambar">{x.nota}</div>}</td>
                  <td className="px-2 py-2 text-xs text-ink-300">{x.centro_costo ?? '—'}</td>
                  <td className="px-2 py-2 text-xs text-ink-300">{x.concepto ?? '—'}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-xs text-ink-300">{empresaDe(x.empresa_id ?? '')?.sigla} · {x.cuenta_id ? cuentaNombre(x.cuenta_id) : (x.banco_texto ?? 'sin banco')}</td>
                  <td className={`num whitespace-nowrap px-2 py-2 text-right font-semibold ${x.valor > 0 ? 'text-esmeralda' : 'text-white'}`}>{pesos(x.valor, true)}</td>
                  <td className="whitespace-nowrap px-2 py-2">{x.movimiento_id && <span className="flex items-center gap-1 text-[11px] text-esmeralda"><CheckCircle2 size={12} /> conciliado</span>}</td>
                </tr>))}</tbody>
            </table>
          </div>
        )}
      </Card>

      {cargarEj && <ImportarEjecutado t={t} empresa={emp === 'todas' ? undefined : emp} cerrar={() => setCargarEj(false)} listo={msg => { setCargarEj(false); setAviso(msg); recargar() }} />}
      {editando && <PagoForm t={t} m={editando} cerrar={() => setEditando(null)} listo={msg => { setEditando(null); setAviso(msg); recargar() }} />}
      {importar && <ImportarExcel t={t} empresa={emp === 'todas' ? empresas[0]?.id : emp} cerrar={() => setImportar(false)} listo={msg => { setImportar(false); setAviso(msg); recargar() }} />}
    </div>
  )
}

function CuentaFila({ c, fila, saldoReal, puede, guardar }: { c: Cuenta; fila?: { inicial: number; final: number; egresos: number; ingresos: number }; saldoReal: number | null; puede: boolean; guardar: (v: number | null) => void }) {
  const [v, setV] = useState(saldoReal == null ? '' : String(saldoReal))
  useEffect(() => setV(saldoReal == null ? '' : String(saldoReal)), [saldoReal])
  const num = v.trim() === '' ? null : Number(v.replace(/[^\d-]/g, ''))
  const cambiado = num !== saldoReal
  return (
    <div className={`rounded-xl border px-3 py-2.5 ${c.activa ? 'border-white/[.07] bg-ink-950/40' : 'border-white/[.04] bg-ink-950/20 opacity-70'}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">{c.banco}{c.principal && <Chip tone="cian">principal</Chip>}{!c.activa && <Chip>inactiva</Chip>}</div>
        <div className="num text-xs text-ink-300">final {pesos(fila?.final)}</div>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <input disabled={!puede} inputMode="numeric" placeholder={saldoReal == null ? `Proyectado ${pesos(fila?.inicial)}` : ''} value={v ? new Intl.NumberFormat('es-CO').format(Number(v.replace(/[^\d-]/g, '')) || 0) : ''}
          onChange={e => setV(e.target.value.replace(/[^\d-]/g, ''))}
          className="inp num flex-1" aria-label={`Saldo real ${c.banco}`} />
        {puede && cambiado && <button className="btn btn-pri" onClick={() => guardar(num)}>Guardar</button>}
      </div>
      <div className="mt-1 text-[11px] text-ink-400">{saldoReal != null ? 'Saldo real registrado' : 'Sin saldo real: se usa el proyectado'}{fila && (fila.egresos || fila.ingresos) ? ` · pagos ${pesos(fila.egresos)}` : ''}</div>
    </div>
  )
}

function PagoForm({ t, m, cerrar, listo }: { t: T; m: Partial<Movimiento>; cerrar: () => void; listo: (msg: string) => void }) {
  const sb = supabase!
  const nuevo = m.id == null
  const [f, setF] = useState({
    empresa_id: m.empresa_id ?? t.empresas[0]?.id ?? '', cuenta_id: m.cuenta_id ?? '', tipo: m.tipo ?? 'egreso', fecha: m.fecha ?? hoy(),
    detalle: m.detalle ?? '', centro_costo: m.centro_costo ?? '', concepto: m.concepto ?? '', valor: m.valor != null ? String(m.valor) : '', observacion: m.observacion ?? '',
  })
  const [repite, setRepite] = useState<'no' | 'semanal' | 'mensual'>('no')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const cuentas = t.cuentas.filter(c => c.empresa_id === f.empresa_id)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const centros = [...new Set(t.movimientos.map(x => x.centro_costo).filter(Boolean))] as string[]
  const conceptos = [...new Set(t.movimientos.map(x => x.concepto).filter(Boolean))] as string[]

  const guardar = async () => {
    const valor = Number(f.valor.replace(/[^\d.]/g, ''))
    if (!f.detalle.trim() || !valor || !f.fecha) { setError('Falta el detalle, la fecha o el valor.'); return }
    setGuardando(true)
    const fila = { ...f, valor, cuenta_id: f.cuenta_id || null, centro_costo: f.centro_costo || null, concepto: f.concepto || null, observacion: f.observacion || null }
    let r
    if (nuevo && repite !== 'no') {
      const d = new Date(f.fecha + 'T00:00:00Z')
      const dia = repite === 'semanal' ? ((d.getUTCDay() + 6) % 7) + 1 : d.getUTCDate()
      r = await sb.from('recurrentes').insert({ empresa_id: fila.empresa_id, cuenta_id: fila.cuenta_id, tipo: fila.tipo, detalle: fila.detalle, centro_costo: fila.centro_costo, concepto: fila.concepto, valor, frecuencia: repite, dia, desde: f.fecha })
      if (!r.error) r = await sb.rpc('generar_recurrentes', { p_hasta: sumarDias(f.fecha, 7 * 20) })
    } else if (nuevo) r = await sb.from('movimientos').insert(fila)
    else r = await sb.from('movimientos').update(fila).eq('id', m.id!)
    setGuardando(false)
    if (r.error) setError(r.error.message)
    else listo(nuevo ? (repite !== 'no' ? `Pago recurrente creado (${repite === 'semanal' ? `cada ${DIAS[((new Date(f.fecha + 'T00:00:00Z').getUTCDay() + 6) % 7)]}` : `el ${+f.fecha.slice(8)} de cada mes`}).` : 'Pago programado.') : 'Pago actualizado.')
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink-950/70 p-4 backdrop-blur-sm" onClick={cerrar}>
      <div className="card w-full max-w-xl p-6" onClick={e => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between"><h3 className="text-lg font-bold text-white">{nuevo ? 'Programar pago' : 'Editar pago'}</h3><button onClick={cerrar} className="ico"><XIcon size={16} /></button></div>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <label className="lbl">Empresa<select className="inp" value={f.empresa_id} onChange={e => setF({ ...f, empresa_id: e.target.value, cuenta_id: '' })}>{t.empresas.filter(e => e.activa).map(e => <option key={e.id} value={e.id}>{e.sigla}</option>)}</select></label>
          <label className="lbl">Banco<select className="inp" value={f.cuenta_id} onChange={set('cuenta_id')}><option value="">Principal de la empresa</option>{cuentas.map(c => <option key={c.id} value={c.id}>{c.banco}{c.activa ? '' : ' (inactiva)'}</option>)}</select></label>
          <label className="lbl">Tipo<select className="inp" value={f.tipo} onChange={set('tipo')}><option value="egreso">Pago (egreso)</option><option value="ingreso">Ingreso</option></select></label>
          <label className="lbl">Fecha de vencimiento<input type="date" className="inp" value={f.fecha} onChange={set('fecha')} /></label>
          <label className="lbl col-span-2">Detalle<input className="inp" value={f.detalle} onChange={set('detalle')} placeholder="Ej. Arriendo oficina" /></label>
          <label className="lbl">Centro de costo<input className="inp" list="centros" value={f.centro_costo} onChange={set('centro_costo')} /><datalist id="centros">{centros.map(c => <option key={c} value={c} />)}</datalist></label>
          <label className="lbl">Concepto<input className="inp" list="conceptos" value={f.concepto} onChange={set('concepto')} /><datalist id="conceptos">{conceptos.map(c => <option key={c} value={c} />)}</datalist></label>
          <label className="lbl">Valor (pesos)<input className="inp num" inputMode="decimal" value={f.valor} onChange={set('valor')} placeholder="1685000" /></label>
          {nuevo && <label className="lbl">Se repite<select className="inp" value={repite} onChange={e => setRepite(e.target.value as typeof repite)}><option value="no">No</option><option value="semanal">Cada semana (mismo día)</option><option value="mensual">Cada mes (mismo día)</option></select></label>}
          <label className="lbl col-span-2">Observación<input className="inp" value={f.observacion} onChange={set('observacion')} /></label>
        </div>
        {!nuevo && m.estado === 'aprobado' && <p className="mt-3 text-xs text-ambar">Este pago ya está aprobado: si cambias el valor, la fecha o el banco y no eres el aprobador, vuelve a quedar por aprobar.</p>}
        {error && <p className="mt-3 text-sm text-rosa">{error}</p>}
        <div className="mt-5 flex justify-end gap-2"><button className="btn" onClick={cerrar}>Cancelar</button><button className="btn btn-pri" disabled={guardando} onClick={guardar}>{guardando ? 'Guardando…' : 'Guardar'}</button></div>
      </div>
    </div>
  )
}
