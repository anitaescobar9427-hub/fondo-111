import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Area, Bar, BarChart, CartesianGrid, ComposedChart, Line, ReferenceLine, XAxis, YAxis } from 'recharts'
import { ArrowLeft, Wallet, Landmark, Scale, ShieldCheck, Waves, TrendingDown, CalendarCheck, Percent, FolderOpen, Copy, Check, Info } from 'lucide-react'
import { PageHeader } from '../components/Layout'
import { Card, Chip, Kpi, PALETA, Segmented, Vacio, nivelTone, rolTone, semaforoTone } from '../components/ui'
import { Chart, ejes, grid, tooltip } from '../components/charts'
import { useFondo } from '../lib/store'
import { compacto, mesCorto, millones, pct, veces } from '../lib/format'
import { agrupar, indiceHoy, mesEquilibrio, necesidadMaxima, total, type Periodo } from '../lib/periodos'

const FILAS: { k: string; label: string; strong?: boolean }[] = [
  { k: 'ingresos', label: 'Ingresos', strong: true },
  { k: 'costos_variables', label: 'Costos variables' },
  { k: 'gastos_fijos', label: 'Gastos fijos' },
  { k: 'ebitda', label: 'EBITDA', strong: true },
  { k: 'capex', label: 'CAPEX' },
  { k: 'intereses', label: 'Intereses' },
  { k: 'amortizacion', label: 'Amortización de capital' },
  { k: 'impuestos', label: 'Impuestos' },
  { k: 'flujo_libre', label: 'Flujo de caja libre', strong: true },
  { k: 'acum', label: 'Caja acumulada' },
]

export default function Proyecto() {
  const { id } = useParams()
  const d = useFondo()
  const c = d.centros.find(x => x.id === id)
  const [per, setPer] = useState<Periodo>('trimestral')
  const [anio, setAnio] = useState<string>('todo')
  const [copiado, setCopiado] = useState(false)
  const n = d.meses.length
  const hoy = indiceHoy(d.meses)
  const anios = [...new Set(d.meses.map(m => m.slice(0, 4)))]

  const s = useMemo(() => {
    const z = new Array(n).fill(0)
    const g = (k: keyof NonNullable<typeof c>['series']) => c?.series[k] || z
    return {
      ingresos: g('ingresos'), costos_variables: g('costos_variables').map(v => -Math.abs(v)), gastos_fijos: g('gastos_fijos').map(v => -Math.abs(v)),
      egresos: g('egresos').map(v => -Math.abs(v)), ebitda: g('ebitda'), capex: g('capex').map(v => -Math.abs(v)),
      intereses: g('intereses').map(v => -Math.abs(v)), amortizacion: g('amortizacion').map(v => -Math.abs(v)), impuestos: g('impuestos').map(v => -Math.abs(v)),
      flujo_libre: g('flujo_libre'), acum: g('flujo_acumulado'),
    }
  }, [c, n])

  if (!c) return <Vacio>No encontramos ese proyecto. <Link to="/proyectos" className="text-cian">Volver</Link></Vacio>

  const rango: [number, number] = anio === 'todo' ? [0, n] : [d.meses.findIndex(m => m.startsWith(anio)), d.meses.findLastIndex(m => m.startsWith(anio)) + 1]
  const flujoSeries = { Ingresos: s.ingresos, Egresos: s.ingresos.map((v, i) => s.flujo_libre[i] - v), 'Flujo libre': s.flujo_libre }
  const pts = agrupar(d.meses, flujoSeries, per, rango[0], rango[1])
  // acumulado al cierre de cada periodo
  let acc = rango[0] > 0 ? s.acum[rango[0] - 1] : 0
  pts.forEach(p => { acc += p['Flujo libre'] as number; p['Caja acumulada'] = acc })

  const tabla = agrupar(d.meses, Object.fromEntries(FILAS.filter(f => f.k !== 'acum').map(f => [f.k, (s as Record<string, number[]>)[f.k]])), per === 'semanal' ? 'mensual' : per, rango[0], rango[1])
  let acc2 = rango[0] > 0 ? s.acum[rango[0] - 1] : 0
  tabla.forEach(p => { acc2 += p.flujo_libre as number; p.acum = acc2 })

  const fl12 = total(s.flujo_libre.slice(hoy, hoy + 12))
  const ingTot = total(s.ingresos); const ebitdaTot = total(s.ebitda)
  const necesidad = necesidadMaxima(s.acum)
  const iNec = s.acum.indexOf(necesidad)
  const eq = mesEquilibrio(s.acum)
  const deudas = d.deudas.filter(x => x.centro === c.id)
  const costoFin = deudas.reduce((a, x) => a + x.saldo * (x.tasa_mensual || 0), 0)
  const servicio = total(s.intereses) + total(s.amortizacion)
  const dscr = servicio ? ebitdaTot / Math.abs(servicio) : null

  const lineas = c.lineas_ingreso.length ? agrupar(d.meses, Object.fromEntries(c.lineas_ingreso.map(l => [l.concepto, l.valores])), 'anual') : []
  const activosBal = c.balance.filter(b => !/TOTAL|POSICI|COBERTURA|Proveedores|Bancos|Terceros|NN|Fecha/i.test(b.concepto))
  const ruta = c.carpeta ? `${d.carpeta_raiz}/${c.carpeta}` : null

  return (
    <>
      <Link to="/proyectos" className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-ink-400 hover:text-white"><ArrowLeft size={14} /> Todos los proyectos</Link>
      <PageHeader eyebrow={c.nivel} title={c.nombre} right={
        <div className="flex flex-wrap gap-2">
          {c.semaforo && <Chip tone={semaforoTone(c.semaforo)}>{c.semaforo}</Chip>}
          {c.rol && <Chip tone={rolTone(c.rol)}>{c.rol}</Chip>}
          <Chip tone={nivelTone(c.nivel)}>{c.nivel}</Chip>
        </div>}>
        {[c.empresa, c.sector, c.region, c.etapa && `Etapa: ${c.etapa}`, c.responsable && `Responsable: ${c.responsable}`].filter(Boolean).join(' · ')}
        {c.tesis && <div className="mt-1 italic text-ink-400">“{c.tesis}”</div>}
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Activos" value={millones(c.activos)} icon={Wallet} tone="violeta" />
        <Kpi label="Deuda" value={millones(c.pasivos)} icon={Landmark} tone="rosa" hint={costoFin ? `Costo financiero ≈ ${millones(costoFin)}/mes` : deudas.length ? 'Sin tasa registrada' : 'Sin deuda'} />
        <Kpi label="Posición neta" value={millones(c.posicion_neta)} icon={Scale} tone={c.posicion_neta >= 0 ? 'esmeralda' : 'rosa'} />
        <Kpi label="Cobertura" value={veces(c.cobertura)} icon={ShieldCheck} tone="cian" hint="Activos / deuda" />
        <Kpi label="Flujo libre 12 m" value={millones(fl12)} icon={Waves} tone={fl12 >= 0 ? 'esmeralda' : 'ambar'} trend={fl12 >= 0 ? 'up' : 'down'} hint={`${mesCorto(d.meses[hoy])} – ${mesCorto(d.meses[Math.min(hoy + 11, n - 1)])}`} />
        <Kpi label="Necesidad máxima de caja" value={necesidad < 0 ? millones(necesidad) : "Ninguna"} icon={TrendingDown} tone="ambar" hint={necesidad < 0 ? `Punto más bajo: ${mesCorto(d.meses[iNec])}` : 'Nunca queda en negativo'} />
        <Kpi label="Punto de equilibrio" value={eq != null ? mesCorto(d.meses[eq]) : s.acum.some(v => v < 0) ? 'No llega' : '—'} icon={CalendarCheck} tone="cielo" hint="Mes en que la caja acumulada vuelve a positivo" />
        <Kpi label="Margen EBITDA" value={ingTot ? pct(ebitdaTot / ingTot) : '—'} icon={Percent} tone="fucsia" hint={dscr ? `Cobertura del servicio de deuda ${veces(dscr)}` : `Ingresos 2026–32: ${millones(ingTot)}`} />
      </div>

      <Card className="mt-4" title="Flujo de caja" subtitle={per === 'semanal' ? 'Vista semanal estimada: la Matriz es mensual y cada mes se reparte por días hasta que carguemos movimientos reales.' : 'Ingresos, egresos y flujo libre por periodo; la línea es la caja acumulada.'}
        right={<div className="flex flex-wrap items-center gap-2">
          <select value={anio} onChange={e => setAnio(e.target.value)} className="rounded-xl border border-white/[.06] bg-ink-950/60 px-3 py-2 text-xs font-semibold text-ink-100 outline-none">
            <option value="todo">2026 – 2032</option>{anios.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
          <Segmented value={per} onChange={setPer} options={[{ value: 'semanal', label: 'Semanal' }, { value: 'mensual', label: 'Mensual' }, { value: 'trimestral', label: 'Trimestral' }, { value: 'anual', label: 'Anual' }]} />
        </div>}>
        <Chart h={340}>
          <ComposedChart data={pts} margin={{ left: 8, right: 8 }} barGap={2}>
            <defs><linearGradient id="gA" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#22d3ee" stopOpacity={.25} /><stop offset="1" stopColor="#22d3ee" stopOpacity={0} /></linearGradient></defs>
            <CartesianGrid {...grid} />
            <XAxis dataKey="label" {...ejes} interval="preserveStartEnd" minTickGap={14} />
            <YAxis {...ejes} tickFormatter={compacto} width={70} />
            <ReferenceLine y={0} stroke="rgba(255,255,255,.25)" />
            {tooltip}
            <Area dataKey="Caja acumulada" type="monotone" stroke="#22d3ee" strokeWidth={2.5} fill="url(#gA)" />
            <Bar dataKey="Ingresos" fill="#34d399" radius={[5, 5, 0, 0]} />
            <Bar dataKey="Egresos" fill="#fb7185" radius={[0, 0, 5, 5]} />
            <Line dataKey="Flujo libre" type="monotone" stroke="#fbbf24" strokeWidth={2} dot={false} />
          </ComposedChart>
        </Chart>
        <div className="scroll-thin mt-5 overflow-x-auto">
          <table className="num w-full min-w-[720px] text-right text-xs">
            <thead><tr className="text-ink-400"><th className="sticky left-0 bg-ink-900 py-2 pr-4 text-left font-semibold">Concepto</th>{tabla.map(p => <th key={p.key} className="whitespace-nowrap px-2 py-2 font-semibold">{p.label}</th>)}<th className="px-2 py-2 font-semibold text-white">Total</th></tr></thead>
            <tbody>
              {FILAS.map(f => {
                const vals = tabla.map(p => p[f.k] as number)
                if (f.k !== 'acum' && !vals.some(v => Math.abs(v) > 0.5)) return null
                return (
                  <tr key={f.k} className={`border-t border-white/[.05] ${f.strong ? 'font-semibold text-white' : 'text-ink-300'}`}>
                    <td className="sticky left-0 whitespace-nowrap bg-ink-900 py-2 pr-4 text-left">{f.label}</td>
                    {vals.map((v, i) => <td key={i} className={`whitespace-nowrap px-2 py-2 ${v < 0 ? 'text-rosa' : ''}`}>{Math.abs(v) < 0.5 ? '·' : compacto(v)}</td>)}
                    <td className="whitespace-nowrap px-2 py-2 text-white">{f.k === 'acum' ? compacto(vals[vals.length - 1] || 0) : compacto(total(vals))}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card title="Ingresos por línea de negocio" subtitle="Proyección anual">
          {lineas.length ? (
            <Chart h={260}>
              <BarChart data={lineas} margin={{ left: 8 }}>
                <CartesianGrid {...grid} />
                <XAxis dataKey="label" {...ejes} />
                <YAxis {...ejes} tickFormatter={compacto} width={70} />
                {tooltip}
                {c.lineas_ingreso.map((l, i) => <Bar key={l.concepto} dataKey={l.concepto} stackId="l" fill={PALETA[i % PALETA.length]} radius={i === c.lineas_ingreso.length - 1 ? [5, 5, 0, 0] : undefined} />)}
              </BarChart>
            </Chart>
          ) : <Vacio>Este proyecto no tiene ingresos desglosados por línea en la Matriz.</Vacio>}
        </Card>
        <Card title="Utilidad real vs proyectada" subtitle="Por mes, a medida que se cargan los cierres">
          <Vacio>Aún no hay datos reales para este proyecto. Cuando registremos el cierre de cada mes verás aquí el real, lo proyectado y la desviación.</Vacio>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card title="Balance al corte" subtitle="Composición de activos" className="xl:col-span-1">
          {activosBal.length ? (
            <ul className="space-y-3">
              {activosBal.map((b, i) => (
                <li key={b.concepto}>
                  <div className="flex justify-between gap-3 text-xs"><span className="text-ink-100">{b.concepto}</span><span className="num text-ink-300">{millones(b.valor)}</span></div>
                  <div className="mt-1 h-2 rounded-full bg-white/[.05]"><div className="h-2 rounded-full" style={{ width: `${Math.min(100, (b.valor / Math.max(...activosBal.map(x => x.valor))) * 100)}%`, background: PALETA[i % PALETA.length] }} /></div>
                </li>
              ))}
            </ul>
          ) : <Vacio>Sin activos cargados.</Vacio>}
        </Card>
        <Card title="Deudas del proyecto" subtitle={`${deudas.length} obligaciones`} className="xl:col-span-2">
          {deudas.length ? (
            <div className="scroll-thin overflow-x-auto">
              <table className="num w-full text-left text-sm">
                <thead><tr className="text-xs text-ink-400"><th className="py-2 font-semibold">Acreedor</th><th className="font-semibold">Tipo</th><th className="text-right font-semibold">Saldo</th><th className="text-right font-semibold">Tasa mensual</th><th className="text-right font-semibold">Inicio</th><th className="text-right font-semibold">Plazo</th></tr></thead>
                <tbody>{deudas.map((x, i) => (
                  <tr key={i} className="border-t border-white/[.05]">
                    <td className="py-2.5 font-semibold text-white">{x.acreedor}{x.notas && <div className="max-w-sm text-xs font-normal text-ink-400">{x.notas}</div>}</td>
                    <td className="text-ink-300">{x.tipo}</td>
                    <td className="text-right text-white">{millones(x.saldo)}</td>
                    <td className="text-right text-ink-300">{x.tasa_mensual ? pct(x.tasa_mensual, 2) : <span className="text-ambar">Sin tasa</span>}</td>
                    <td className="text-right text-ink-300">{x.fecha_inicio ? mesCorto(x.fecha_inicio.slice(0, 7)) : '—'}</td>
                    <td className="text-right text-ink-300">{x.plazo ? `${x.plazo} m` : '—'}</td>
                  </tr>))}</tbody>
              </table>
            </div>
          ) : <Vacio>Este proyecto no tiene deudas registradas.</Vacio>}
        </Card>
      </div>

      <Card className="mt-4" title={<span className="flex items-center gap-2"><FolderOpen size={16} className="text-ambar" /> Carpeta del proyecto</span>} subtitle="Los documentos viven en tu computador, en la carpeta de 111">
        {ruta ? (
          <div className="flex flex-wrap items-center gap-3">
            <code className="min-w-0 flex-1 truncate rounded-xl bg-ink-950/70 px-3 py-2.5 text-xs text-ink-300">{ruta}</code>
            <button onClick={() => { navigator.clipboard?.writeText(ruta); setCopiado(true); setTimeout(() => setCopiado(false), 1500) }} className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 px-3 py-2 text-xs font-semibold text-ink-100 hover:bg-white/5">
              {copiado ? <Check size={14} className="text-esmeralda" /> : <Copy size={14} />} {copiado ? 'Copiada' : 'Copiar ruta'}
            </button>
          </div>
        ) : <Vacio>Este proyecto aún no tiene carpeta propia dentro de la carpeta de 111.</Vacio>}
        <p className="mt-3 flex items-start gap-2 text-xs text-ink-400"><Info size={14} className="mt-0.5 shrink-0" /> Para abrirla: copia la ruta, y en Finder usa Ir → Ir a la carpeta (⇧⌘G). Más adelante podemos subir los documentos clave a la nube para abrirlos desde aquí.</p>
      </Card>
    </>
  )
}
