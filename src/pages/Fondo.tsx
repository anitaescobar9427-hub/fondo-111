import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, Cell, ComposedChart, Line, Pie, PieChart, ReferenceLine, Scatter, ScatterChart, XAxis, YAxis, ZAxis, CartesianGrid, Tooltip, Area } from 'recharts'
import { Wallet, Scale, TrendingUp, ShieldCheck, Waves, Landmark, ArrowUpRight } from 'lucide-react'
import { PageHeader } from '../components/Layout'
import { Card, Chip, Kpi, PALETA, Segmented, Vacio, nivelTone, rolTone, semaforoTone } from '../components/ui'
import { Chart, ejes, grid, Tip, tooltip } from '../components/charts'
import { useFondo } from '../lib/store'
import { compacto, mesCorto, millones, pct, veces } from '../lib/format'
import { agrupar, indiceHoy, sumarSeries, type Periodo } from '../lib/periodos'

export default function Fondo() {
  const d = useFondo()
  const [per, setPer] = useState<Periodo>('anual')
  const n = d.meses.length
  const hoy = indiceHoy(d.meses)
  const proyectos = d.centros.filter(c => c.nivel !== 'Gasto General')

  const t = useMemo(() => {
    const activos = d.centros.reduce((s, c) => s + c.activos, 0)
    const pasivos = d.centros.reduce((s, c) => s + c.pasivos, 0)
    const porAcr = new Map<string, number>()
    d.deudas.forEach(x => porAcr.set(x.acreedor, (porAcr.get(x.acreedor) || 0) + x.saldo))
    const [acrNombre, inmo] = [...porAcr.entries()].sort((a, b) => b[1] - a[1])[0] ?? ['—', 0]
    const fl = sumarSeries(d.centros, 'flujo_libre', n)
    const fl12 = fl.slice(hoy, hoy + 12).reduce((a, b) => a + b, 0)
    const ebitda = sumarSeries(proyectos, 'ebitda', n)
    return { activos, pasivos, neta: activos - pasivos, cob: pasivos ? activos / pasivos : null, inmo, acrNombre, fl12, fl, ebitda }
  }, [d, n, hoy, proyectos])

  // Distribución del capital (activos) por proyecto
  const dist = useMemo(() => {
    const arr = d.centros.filter(c => c.activos > 0).sort((a, b) => b.activos - a.activos)
    const top = arr.slice(0, 7).map(c => ({ name: c.nombre, value: c.activos, id: c.id }))
    const resto = arr.slice(7).reduce((s, c) => s + c.activos, 0)
    if (resto) top.push({ name: 'Otros', value: resto, id: '' })
    return top
  }, [d])

  const neta = useMemo(() => d.centros.filter(c => c.activos || c.pasivos).map(c => ({ name: c.nombre, id: c.id, activos: c.activos, pasivos: -c.pasivos, neta: c.posicion_neta })).sort((a, b) => b.neta - a.neta), [d])

  // Flujo proyectado consolidado: top contribuyentes como series apiladas
  const flujo = useMemo(() => {
    const tops = [...d.centros].sort((a, b) => Math.abs((b.series.flujo_libre || []).reduce((s, x) => s + Math.abs(x), 0)) - Math.abs((a.series.flujo_libre || []).reduce((s, x) => s + Math.abs(x), 0))).slice(0, 6)
    const series: Record<string, number[]> = {}
    tops.forEach(c => (series[c.nombre] = c.series.flujo_libre || new Array(n).fill(0)))
    const otros = new Array(n).fill(0)
    d.centros.filter(c => !tops.includes(c)).forEach(c => (c.series.flujo_libre || []).forEach((v, i) => (otros[i] += v)))
    series['Otros'] = otros
    series['__total'] = t.fl
    const pts = agrupar(d.meses, series, per)
    let acc = 0
    pts.forEach(p => { acc += p.__total as number; p.__acum = acc })
    return { pts, nombres: [...tops.map(c => c.nombre), 'Otros'] }
  }, [d, per, n, t.fl])

  const scatter = proyectos.filter(c => c.activos || c.pasivos || c.flujo_12m).map(c => {
    const f = (c.series.flujo_libre || []).slice(hoy, hoy + 12).reduce((a, b) => a + b, 0)
    return { x: f, y: c.posicion_neta, z: Math.max(c.activos, 3e8), name: c.nombre, rol: f > 5e8 ? 'Fuente de Capital' : f < 0 ? 'Necesita Capital' : 'Neutral' }
  })
  const fuentes = scatter.filter(s => s.rol === 'Fuente de Capital').sort((a, b) => b.x - a.x)
  const necesitan = scatter.filter(s => s.rol === 'Necesita Capital').sort((a, b) => a.x - b.x)

  const ebitdaAnual = agrupar(d.meses, { proyectado: t.ebitda }, 'anual')

  return (
    <>
      <PageHeader eyebrow="Vista de fondo" title={<>El fondo, <span className="grad-text">de un vistazo</span></>}
        right={<Link to="/mapa" className="group inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violeta to-cian px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-violeta/25">Ver el mapa del fondo <ArrowUpRight size={16} className="transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" /></Link>}>
        Balance con corte de la Matriz y flujos proyectados ene 2026 – dic 2032. Cifras en millones de pesos.
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Activos" value={millones(t.activos)} icon={Wallet} tone="violeta" hint={`${d.centros.filter(c => c.activos > 0).length} centros con activos`} />
        <Kpi label="Pasivos" value={millones(t.pasivos)} icon={Landmark} tone="rosa" hint={`${d.deudas.length} obligaciones registradas`} />
        <Kpi label="Patrimonio neto" value={millones(t.neta)} icon={Scale} tone="esmeralda" hint="Activos − pasivos" />
        <Kpi label="Cobertura" value={veces(t.cob)} icon={ShieldCheck} tone="cian" hint="Activos por cada peso de deuda" />
        <Kpi label="Flujo libre 12 m" value={millones(t.fl12)} icon={Waves} tone={t.fl12 >= 0 ? 'esmeralda' : 'ambar'} trend={t.fl12 >= 0 ? 'up' : 'down'} hint={`${mesCorto(d.meses[hoy])} – ${mesCorto(d.meses[Math.min(hoy + 11, n - 1)])}`} />
        <Kpi label="Acreedor principal" value={pct(t.inmo / t.pasivos)} icon={TrendingUp} tone="fucsia" hint={`${t.acrNombre}: ${millones(t.inmo)} del pasivo`} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-5">
        <Card className="xl:col-span-2" title="¿Dónde está invertido el capital?" subtitle="Activos por centro de costo">
          <div className="grid items-center gap-4 sm:grid-cols-2">
            <Chart h={240}>
              <PieChart>
                <Pie data={dist} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="95%" paddingAngle={2} stroke="none">
                  {dist.map((_, i) => <Cell key={i} fill={PALETA[i % PALETA.length]} />)}
                </Pie>
                <Tooltip content={<Tip />} />
              </PieChart>
            </Chart>
            <ul className="space-y-2 text-sm">
              {dist.map((x, i) => (
                <li key={x.name} className="flex items-center justify-between gap-3">
                  <span className="flex min-w-0 items-center gap-2"><i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: PALETA[i % PALETA.length] }} />
                    {x.id ? <Link to={`/proyectos/${x.id}`} className="truncate text-ink-100 hover:text-white hover:underline">{x.name}</Link> : <span className="text-ink-300">{x.name}</span>}</span>
                  <span className="num shrink-0 text-ink-300">{pct(x.value / t.activos)}</span>
                </li>
              ))}
            </ul>
          </div>
        </Card>

        <Card className="xl:col-span-3" title="Activos, deuda y posición neta por proyecto" subtitle="Barras hacia la derecha: activos. Hacia la izquierda: deuda. Punto: posición neta.">
          <Chart h={Math.max(240, neta.length * 30)}>
            <ComposedChart data={neta} layout="vertical" margin={{ left: 8, right: 16 }} barCategoryGap={6} stackOffset="sign">
              <CartesianGrid {...grid} horizontal={false} vertical />
              <XAxis type="number" {...ejes} tickFormatter={compacto} />
              <YAxis type="category" dataKey="name" {...ejes} width={150} />
              <ReferenceLine x={0} stroke="rgba(255,255,255,.25)" />
              {tooltip}
              <Bar dataKey="activos" name="Activos" stackId="a" fill="#8b5cf6" radius={[0, 6, 6, 0]} />
              <Bar dataKey="pasivos" name="Deuda" stackId="a" fill="#fb7185" radius={[6, 0, 0, 6]} />
              <Scatter dataKey="neta" name="Posición neta" fill="#34d399" />
            </ComposedChart>
          </Chart>
        </Card>
      </div>

      <Card className="mt-4" title="Flujo de caja libre proyectado del fondo" subtitle="Aporte de cada proyecto (barras) y caja acumulada del fondo (línea)"
        right={<Segmented value={per} onChange={setPer} options={[{ value: 'mensual', label: 'Mensual' }, { value: 'trimestral', label: 'Trimestral' }, { value: 'anual', label: 'Anual' }]} />}>
        <Chart h={340}>
          <ComposedChart data={flujo.pts} stackOffset="sign" margin={{ left: 8, right: 8 }}>
            <defs><linearGradient id="gAcum" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#22d3ee" stopOpacity={.25} /><stop offset="1" stopColor="#22d3ee" stopOpacity={0} /></linearGradient></defs>
            <CartesianGrid {...grid} />
            <XAxis dataKey="label" {...ejes} interval="preserveStartEnd" minTickGap={16} />
            <YAxis {...ejes} tickFormatter={compacto} width={70} />
            <ReferenceLine y={0} stroke="rgba(255,255,255,.25)" />
            {tooltip}
            {flujo.nombres.map((nm, i) => <Bar key={nm} dataKey={nm} name={nm} stackId="f" fill={nm === 'Otros' ? '#3b4675' : PALETA[i % PALETA.length]} />)}
            <Area dataKey="__acum" name="Caja acumulada" type="monotone" stroke="#22d3ee" strokeWidth={2.5} fill="url(#gAcum)" />
            <Line dataKey="__total" name="Flujo neto del periodo" type="monotone" stroke="#ffffff" strokeWidth={1.5} strokeDasharray="4 3" dot={false} />
          </ComposedChart>
        </Chart>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-400">
          {flujo.nombres.map((nm, i) => <span key={nm} className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ background: nm === 'Otros' ? '#3b4675' : PALETA[i % PALETA.length] }} />{nm}</span>)}
          <span className="flex items-center gap-1.5"><i className="h-0.5 w-4 bg-cian" />Caja acumulada</span>
        </div>
      </Card>

      <div className="mt-4 grid gap-4 xl:grid-cols-5">
        <Card className="xl:col-span-3" title="Asignación de capital" subtitle="Cada burbuja es un proyecto: a la derecha genera caja en los próximos 12 meses, arriba tiene más patrimonio. Tamaño = activos.">
          <Chart h={340}>
            <ScatterChart margin={{ left: 8, right: 24, top: 10 }}>
              <CartesianGrid stroke="rgba(255,255,255,.06)" />
              <XAxis type="number" dataKey="x" name="Flujo 12 m" {...ejes} tickFormatter={compacto} />
              <YAxis type="number" dataKey="y" name="Posición neta" {...ejes} tickFormatter={compacto} width={70} />
              <ZAxis type="number" dataKey="z" range={[60, 1400]} />
              <ReferenceLine x={0} stroke="rgba(255,255,255,.25)" />
              <ReferenceLine y={0} stroke="rgba(255,255,255,.25)" />
              <Tooltip cursor={false} content={({ active, payload }) => {
                if (!active || !payload?.length) return null
                const p = payload[0].payload as typeof scatter[number]
                return <div className="rounded-xl border border-white/10 bg-ink-850/95 px-3 py-2 text-xs"><div className="font-semibold text-white">{p.name}</div><div className="text-ink-300">Flujo 12 m: <b className="text-white">{millones(p.x)}</b></div><div className="text-ink-300">Posición neta: <b className="text-white">{millones(p.y)}</b></div></div>
              }} />
              <Scatter data={scatter}>
                {scatter.map((s, i) => <Cell key={i} fill={s.rol === 'Fuente de Capital' ? '#34d399' : s.rol === 'Necesita Capital' ? '#fb7185' : '#7d87b3'} fillOpacity={.75} stroke="#fff" strokeOpacity={.3} />)}
              </Scatter>
            </ScatterChart>
          </Chart>
        </Card>
        <Card className="xl:col-span-2" title="¿Quién financia a quién?" subtitle="Próximos 12 meses">
          <div className="space-y-5">
            <div>
              <div className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-esmeralda"><span>Generan caja</span><span className="num">{millones(fuentes.reduce((s, x) => s + x.x, 0))}</span></div>
              {fuentes.map(f => <Barra key={f.name} label={f.name} v={f.x} max={Math.max(...scatter.map(s => Math.abs(s.x)))} color="#34d399" />)}
            </div>
            <div>
              <div className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-rosa"><span>Necesitan capital</span><span className="num">{millones(necesitan.reduce((s, x) => s + x.x, 0))}</span></div>
              {necesitan.map(f => <Barra key={f.name} label={f.name} v={f.x} max={Math.max(...scatter.map(s => Math.abs(s.x)))} color="#fb7185" />)}
            </div>
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-5">
        <Card className="xl:col-span-3" title="Utilidad generada vs proyectada" subtitle="EBITDA de los proyectos por año. La barra real aparece a medida que se cargan los cierres mensuales.">
          <Chart h={240}>
            <BarChart data={ebitdaAnual} margin={{ left: 8 }}>
              <CartesianGrid {...grid} />
              <XAxis dataKey="label" {...ejes} />
              <YAxis {...ejes} tickFormatter={compacto} width={70} />
              <ReferenceLine y={0} stroke="rgba(255,255,255,.25)" />
              {tooltip}
              <Bar dataKey="proyectado" name="Proyectado" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
            </BarChart>
          </Chart>
          <div className="mt-3"><Vacio>Aún no hay cierres reales cargados. Cuando registremos el real de cada mes, aquí verás real contra proyectado y la desviación por proyecto.</Vacio></div>
        </Card>
        <Card className="xl:col-span-2" title="Semáforo de los proyectos" subtitle="Cobertura de activos sobre deuda">
          <div className="grid grid-cols-1 gap-2">
            {proyectos.filter(c => c.activos || c.pasivos).sort((a, b) => (a.cobertura ?? 9) - (b.cobertura ?? 9)).map(c => (
              <Link key={c.id} to={`/proyectos/${c.id}`} className="flex items-center justify-between rounded-xl border border-white/[.05] bg-ink-950/40 px-3 py-2 text-sm transition hover:border-violeta/40 hover:bg-violeta/[.06]">
                <span className="flex items-center gap-2"><Chip tone={nivelTone(c.nivel)}>{c.nivel.replace('Proyecto ', '')}</Chip><span className="text-white">{c.nombre}</span></span>
                <span className="flex items-center gap-2"><span className="num text-xs text-ink-300">{veces(c.cobertura)}</span><Chip tone={semaforoTone(c.semaforo)}>{c.semaforo}</Chip></span>
              </Link>
            ))}
          </div>
        </Card>
      </div>
      <p className="mt-6 text-xs text-ink-400">Roles por flujo de los próximos 12 meses: genera caja si supera $500 M, necesita capital si es negativo (mismo criterio de la Matriz). <Chip tone={rolTone('Fuente de Capital')}>Fuente</Chip> <Chip tone={rolTone('Necesita Capital')}>Necesita</Chip></p>
    </>
  )
}

function Barra({ label, v, max, color }: { label: string; v: number; max: number; color: string }) {
  return (
    <div className="mb-2">
      <div className="flex justify-between text-xs"><span className="text-ink-100">{label}</span><span className="num text-ink-300">{millones(v)}</span></div>
      <div className="mt-1 h-2 rounded-full bg-white/[.05]"><div className="h-2 rounded-full" style={{ width: `${Math.max(3, (Math.abs(v) / max) * 100)}%`, background: `linear-gradient(90deg, ${color}, ${color}99)` }} /></div>
    </div>
  )
}
