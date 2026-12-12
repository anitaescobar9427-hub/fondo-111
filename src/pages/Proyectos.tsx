import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Area, AreaChart } from 'recharts'
import { PageHeader } from '../components/Layout'
import { Chip, Segmented, nivelTone, rolTone, semaforoTone } from '../components/ui'
import { useFondo } from '../lib/store'
import { millones } from '../lib/format'
import { agrupar } from '../lib/periodos'

type F = 'todos' | 'n1' | 'n2' | 'gg'
export default function Proyectos() {
  const d = useFondo()
  const [f, setF] = useState<F>('todos')
  const lista = d.centros.filter(c => f === 'todos' || (f === 'n1' && c.nivel.includes('1')) || (f === 'n2' && c.nivel.includes('2')) || (f === 'gg' && c.nivel === 'Gasto General'))
  return (
    <>
      <PageHeader eyebrow="Portafolio" title="Proyectos y centros de costo" right={
        <Segmented value={f} onChange={setF} options={[{ value: 'todos', label: `Todos (${d.centros.length})` }, { value: 'n1', label: 'Nivel 1' }, { value: 'n2', label: 'Nivel 2' }, { value: 'gg', label: 'Gastos generales' }]} />}>
        Entra a cualquier proyecto para ver su tablero financiero, su flujo de caja y su carpeta.
      </PageHeader>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {lista.map(c => {
          const pts = agrupar(d.meses, { a: c.series.flujo_acumulado || [] }, 'trimestral')
          const sinDatos = !c.activos && !c.pasivos && !(c.series.flujo_libre || []).some(v => v)
          const col = c.posicion_neta >= 0 ? '#34d399' : '#fb7185'
          return (
            <Link key={c.id} to={`/proyectos/${c.id}`} className="card group p-5 transition hover:-translate-y-0.5 hover:border-violeta/40">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap gap-1.5"><Chip tone={nivelTone(c.nivel)}>{c.nivel.replace('Proyecto ', '')}</Chip>{c.semaforo && c.semaforo !== 'Sin pasivos' && <Chip tone={semaforoTone(c.semaforo)}>{c.semaforo}</Chip>}</div>
                  <h3 className="mt-2 truncate text-lg font-bold text-white group-hover:text-cian">{c.nombre}</h3>
                  <p className="text-xs text-ink-400">{[c.sector, c.region].filter(Boolean).join(' · ') || '—'}</p>
                </div>
                {c.rol && <Chip tone={rolTone(c.rol)}>{c.rol.replace(' de Capital', '').replace(' Capital', '')}</Chip>}
              </div>
              {sinDatos ? <div className="mt-6 rounded-xl border border-dashed border-white/10 py-6 text-center text-xs text-ink-400">Sin cifras cargadas todavía</div> : (
                <>
                  <div className="mt-4 grid grid-cols-3 gap-2">
                    {[['Activos', c.activos], ['Deuda', c.pasivos], ['Neta', c.posicion_neta]].map(([l, v]) => (
                      <div key={l as string}><div className="text-[10px] uppercase tracking-wider text-ink-400">{l}</div><div className="num text-sm font-bold text-white">{millones(v as number)}</div></div>
                    ))}
                  </div>
                  <div className="mt-3 h-14">
                    <AreaChart width={340} height={56} data={pts} style={{ width: '100%' }}>
                      <defs><linearGradient id={`g-${c.id}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={col} stopOpacity={.4} /><stop offset="1" stopColor={col} stopOpacity={0} /></linearGradient></defs>
                      <Area dataKey="a" type="monotone" stroke={col} strokeWidth={2} fill={`url(#g-${c.id})`} isAnimationActive={false} />
                    </AreaChart>
                  </div>
                  <div className="text-[11px] text-ink-400">Caja acumulada proyectada 2026–2032</div>
                </>
              )}
            </Link>
          )
        })}
      </div>
    </>
  )
}
