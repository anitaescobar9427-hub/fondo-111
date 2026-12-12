import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, Tooltip, XAxis, YAxis } from 'recharts'
import { Landmark, Gift, Percent, Users } from 'lucide-react'
import { PageHeader } from '../components/Layout'
import { Card, Chip, Kpi, PALETA } from '../components/ui'
import { Chart, ejes, grid, Tip, tooltip } from '../components/charts'
import { useFondo } from '../lib/store'
import { compacto, millones, pct } from '../lib/format'

export default function Deuda() {
  const d = useFondo()
  const nombre = (id: string) => d.entidades.find(e => e.id === id)?.nombre ?? id
  const centro = (id: string) => d.centros.find(c => c.id === id)?.nombre ?? id

  const porAcreedor = useMemo(() => {
    const m = new Map<string, Record<string, number | string>>()
    const proys = new Set<string>()
    d.deudas.forEach(x => {
      const k = x.acreedor === 'Intereses W' ? 'W' : x.acreedor
      if (!m.has(k)) m.set(k, { name: k, total: 0 })
      const r = m.get(k)!; const p = centro(x.centro); proys.add(p)
      r[p] = ((r[p] as number) || 0) + x.saldo; r.total = (r.total as number) + x.saldo
    })
    return { data: [...m.values()].sort((a, b) => (b.total as number) - (a.total as number)), proys: [...proys] }
  }, [d])

  const total = d.deudas.reduce((s, x) => s + x.saldo, 0)
  const totAcr = new Map<string, number>()
  d.deudas.forEach(x => totAcr.set(x.acreedor, (totAcr.get(x.acreedor) || 0) + x.saldo))
  const principal = [...totAcr.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
  const inmoEnt = d.entidades.find(e => e.nombre === principal)
  const inmoId = inmoEnt?.id ?? ''
  const inmo = d.deudas.filter(x => x.acreedor === principal)
  const inmoTot = inmo.reduce((s, x) => s + x.saldo, 0)
  const costoMes = d.deudas.reduce((s, x) => s + x.saldo * (x.tasa_mensual || 0), 0)
  const especie = d.relaciones.filter(r => r.tipo === 'especie' && r.destino === inmoId)
  const especieTot = especie.reduce((s, r) => s + (r.monto || 0), 0)
  const socios = d.relaciones.filter(r => r.tipo === 'deuda' && r.destino === inmoId && !d.entidades.find(e => e.id === r.origen && e.tipo === 'proyecto'))
  const tasaProm = total ? d.deudas.filter(x => x.tasa_mensual).reduce((s, x) => s + x.saldo * (x.tasa_mensual || 0), 0) / d.deudas.filter(x => x.tasa_mensual).reduce((s, x) => s + x.saldo, 0) : 0

  return (
    <>
      <PageHeader eyebrow="Pasivos" title="Deuda y acreedores">
        Quién le presta al fondo, a qué proyectos, a qué tasa, y cómo se ha pagado la deuda con el acreedor principal.
      </PageHeader>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Deuda total (Matriz)" value={millones(total)} icon={Landmark} tone="rosa" hint={`${d.deudas.length} obligaciones`} />
        <Kpi label={principal || 'Acreedor principal'} value={millones(inmoTot)} icon={Landmark} tone="fucsia" hint={`${pct(inmoTot / total)} del pasivo · ${inmo.length} partidas`} />
        <Kpi label="Abonos en especie" value={millones(especieTot)} icon={Gift} tone="ambar" hint={`${especie.length} activos entregados a ${principal}`} />
        <Kpi label="Costo financiero" value={`${millones(costoMes)}/mes`} icon={Percent} tone="cian" hint={`Tasa promedio ponderada ${pct(tasaProm, 2)} mensual (solo deudas con tasa)`} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-5">
        <Card className="xl:col-span-3" title="Deuda por acreedor" subtitle="Cada color es el proyecto que carga la deuda">
          <Chart h={Math.max(260, porAcreedor.data.length * 44)}>
            <BarChart data={porAcreedor.data} layout="vertical" margin={{ left: 8, right: 16 }}>
              <CartesianGrid {...grid} horizontal={false} vertical />
              <XAxis type="number" {...ejes} tickFormatter={compacto} />
              <YAxis type="category" dataKey="name" {...ejes} width={150} />
              {tooltip}
              {porAcreedor.proys.map((p, i) => <Bar key={p} dataKey={p} stackId="a" fill={PALETA[i % PALETA.length]} />)}
            </BarChart>
          </Chart>
        </Card>
        <Card className="xl:col-span-2" title={`${principal} por proyecto`} subtitle={inmoEnt?.nota ?? undefined}>
          <Chart h={220}>
            <PieChart>
              <Pie data={inmo.map(x => ({ name: centro(x.centro), value: x.saldo }))} dataKey="value" nameKey="name" innerRadius="60%" outerRadius="95%" paddingAngle={2} stroke="none">
                {inmo.map((_, i) => <Cell key={i} fill={PALETA[i % PALETA.length]} />)}
              </Pie>
              <Tooltip content={<Tip />} />
            </PieChart>
          </Chart>
          <ul className="mt-3 space-y-1.5 text-sm">
            {inmo.map((x, i) => <li key={i} className="flex justify-between gap-3"><span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full" style={{ background: PALETA[i % PALETA.length] }} /><Link to={`/proyectos/${x.centro}`} className="hover:underline">{centro(x.centro)}</Link></span><span className="num text-ink-300">{millones(x.saldo)}</span></li>)}
          </ul>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card title="Cómo se ha pagado: abonos en especie" subtitle="Cada abono se aplica 50% a capital y 50% a intereses">
          <ol className="relative ml-3 border-l border-ambar/30">
            {especie.map((r, i) => (
              <li key={i} className="mb-5 ml-5">
                <span className="absolute -left-[7px] mt-1.5 h-3.5 w-3.5 rounded-full border-2 border-ink-900 bg-ambar shadow-[0_0_12px_#fbbf24]" />
                <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold text-white">{r.descripcion?.split('.')[0]}</span><span className="num font-bold text-ambar">{millones(r.monto)}</span></div>
                <div className="text-xs text-ink-400">Entregado por {nombre(r.origen)}</div>
              </li>
            ))}
          </ol>
        </Card>
        <Card title={<span className="flex items-center gap-2"><Users size={16} className="text-cielo" /> Saldo por socio con {principal}</span>} subtitle="Según estados de cuenta de nov 2026">
          <div className="space-y-4">
            {socios.map(r => {
              const max = Math.max(...socios.map(x => x.monto || 0))
              return (
                <div key={r.origen}>
                  <div className="flex justify-between text-sm"><span className="font-semibold text-white">{nombre(r.origen)}</span><span className="num font-bold text-white">{millones(r.monto)}</span></div>
                  <div className="mt-1.5 h-3 rounded-full bg-white/[.05]"><div className="h-3 rounded-full bg-gradient-to-r from-cielo to-violeta" style={{ width: `${((r.monto || 0) / max) * 100}%` }} /></div>
                  <p className="mt-1 text-xs text-ink-400">{r.descripcion}</p>
                </div>
              )
            })}
            <div className="rounded-xl border border-ambar/20 bg-ambar/[.06] p-3 text-xs text-ambar">Por conciliar: la Matriz registra {millones(inmoTot)} con {principal}, y los estados de cuenta suman {millones(socios.reduce((s, x) => s + (x.monto || 0), 0))}. Los valores de los abonos también difieren de la Matriz.</div>
          </div>
        </Card>
      </div>

      <Card className="mt-4" title="Todas las obligaciones">
        <div className="scroll-thin overflow-x-auto">
          <table className="num w-full min-w-[760px] text-left text-sm">
            <thead><tr className="text-xs text-ink-400"><th className="py-2 font-semibold">Proyecto</th><th className="font-semibold">Acreedor</th><th className="font-semibold">Tipo</th><th className="text-right font-semibold">Saldo</th><th className="text-right font-semibold">Tasa mensual</th><th className="text-right font-semibold">Costo / mes</th><th className="font-semibold"> </th></tr></thead>
            <tbody>{[...d.deudas].sort((a, b) => b.saldo - a.saldo).map((x, i) => (
              <tr key={i} className="border-t border-white/[.05]">
                <td className="py-2.5"><Link to={`/proyectos/${x.centro}`} className="font-semibold text-white hover:text-cian">{centro(x.centro)}</Link></td>
                <td className="text-ink-100">{x.acreedor}</td><td className="text-ink-400">{x.tipo}</td>
                <td className="text-right font-semibold text-white">{millones(x.saldo)}</td>
                <td className="text-right text-ink-300">{x.tasa_mensual ? pct(x.tasa_mensual, 2) : '—'}</td>
                <td className="text-right text-ink-300">{x.tasa_mensual ? millones(x.saldo * x.tasa_mensual) : '—'}</td>
                <td>{x.tasa_mensual == null && <Chip tone="ambar">Falta tasa</Chip>}</td>
              </tr>))}</tbody>
          </table>
        </div>
      </Card>
    </>
  )
}
