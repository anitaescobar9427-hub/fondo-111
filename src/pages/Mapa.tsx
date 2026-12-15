import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ReactFlow, Background, Controls, Handle, MarkerType, Position, type Edge, type Node, type NodeProps } from '@xyflow/react'
import { Building2, Landmark, User, Users, Briefcase, Handshake, Sparkles, X, ArrowUpRight } from 'lucide-react'
import { useFondo } from '../lib/store'
import { millones } from '../lib/format'
import type { Entidad, Relacion, TipoEntidad, TipoRelacion } from '../lib/types'
import { Chip, semaforoTone } from '../components/ui'

const TIPO_ENT: Record<TipoEntidad, { c: string; icon: typeof User; label: string }> = {
  fondo: { c: '#c084fc', icon: Sparkles, label: 'Fondo' },
  socio: { c: '#60a5fa', icon: User, label: 'Socio / familia' },
  tercero: { c: '#2dd4bf', icon: Users, label: 'Tercero' },
  vehiculo: { c: '#8b5cf6', icon: Building2, label: 'Empresa / vehículo' },
  proyecto: { c: '#22d3ee', icon: Briefcase, label: 'Proyecto' },
  acreedor: { c: '#fb7185', icon: Landmark, label: 'Acreedor' },
  contraparte: { c: '#fbbf24', icon: Handshake, label: 'Contraparte' },
}
export const TIPO_REL: Record<TipoRelacion, { c: string; label: string; anim?: boolean; dash?: string }> = {
  propiedad: { c: '#a78bfa', label: 'Propiedad' },
  gestion: { c: '#6d7bb8', label: 'Gestión / administra', dash: '2 4' },
  deuda: { c: '#fb7185', label: 'Deuda' },
  especie: { c: '#fbbf24', label: 'Abono / pago en especie', anim: true },
  caja: { c: '#34d399', label: 'Flujo de caja', anim: true },
  aporte: { c: '#22d3ee', label: 'Aporte', anim: true },
  prestamo: { c: '#e879f9', label: 'Préstamo otorgado', anim: true },
}
const COLS = ['Personas', 'Fondo y empresas', 'Proyectos', 'Acreedores y contrapartes']
const XS = [0, 360, 740, 1160]

type NData = { e: Entidad; dim: boolean; sel: boolean; sub?: string; semaforo?: string | null }

function EntNode({ data }: NodeProps<Node<NData>>) {
  const t = TIPO_ENT[data.e.tipo]; const Icon = t.icon
  return (
    <div className={`w-[260px] rounded-2xl border px-3 py-2.5 backdrop-blur transition-all duration-200 ${data.sel ? 'scale-[1.04]' : ''}`}
      style={{ opacity: data.dim ? 0.18 : 1, borderColor: data.sel ? t.c : 'rgba(20,26,51,.08)', background: `linear-gradient(135deg, ${t.c}22, rgba(255,255,255,.96) 60%)`, boxShadow: data.sel ? `0 0 0 3px ${t.c}33, 0 12px 40px -10px ${t.c}88` : '0 6px 18px -12px rgba(20,26,51,.25)' }}>
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !border-0 !bg-transparent" />
      <div className="flex items-center gap-2.5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl" style={{ background: `${t.c}26`, color: t.c }}><Icon size={16} /></span>
        <div className="min-w-0">
          <div className="truncate text-[13px] font-semibold leading-tight text-white">{data.e.nombre}</div>
          <div className="truncate text-[11px] text-ink-400">{data.sub ?? t.label}</div>
        </div>
        {data.semaforo && data.semaforo !== 'Sin pasivos' && <span className="ml-auto h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: semaforoTone(data.semaforo) === 'esmeralda' ? '#34d399' : semaforoTone(data.semaforo) === 'ambar' ? '#fbbf24' : '#fb7185' }} />}
      </div>
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !border-0 !bg-transparent" />
    </div>
  )
}
function ColHeader({ data }: NodeProps<Node<{ label: string }>>) {
  return <div className="w-[260px] text-[11px] font-bold uppercase tracking-[.16em] text-ink-400">{data.label}</div>
}
const nodeTypes = { ent: EntNode, col: ColHeader }

export default function Mapa() {
  const d = useFondo()
  const [sel, setSel] = useState<string | null>(null)
  const [tipos, setTipos] = useState<Set<TipoRelacion>>(new Set(Object.keys(TIPO_REL) as TipoRelacion[]))
  const [todos, setTodos] = useState(false)
  const centro = useMemo(() => new Map(d.centros.map(c => [c.id, c])), [d])

  const visibles = useMemo(() => {
    const relCount = new Map<string, number>()
    d.relaciones.forEach(r => { if (r.tipo !== 'gestion') { relCount.set(r.origen, (relCount.get(r.origen) || 0) + 1); relCount.set(r.destino, (relCount.get(r.destino) || 0) + 1) } })
    return d.entidades.filter(e => {
      if (e.tipo !== 'proyecto' || todos) return true
      const c = e.centro ? centro.get(e.centro) : null
      const tieneCifras = c && (c.activos || c.pasivos || (c.series.flujo_libre || []).some(v => v))
      return tieneCifras || relCount.get(e.id)
    })
  }, [d, todos, centro])

  const vecinos = useMemo(() => {
    if (!sel) return null
    const s = new Set([sel])
    d.relaciones.forEach(r => { if (tipos.has(r.tipo) && (r.origen === sel || r.destino === sel)) { s.add(r.origen); s.add(r.destino) } })
    return s
  }, [sel, d, tipos])

  const { nodes, edges } = useMemo(() => {
    const byCol: Record<number, Entidad[]> = {}
    visibles.forEach(e => (byCol[e.col] ||= []).push(e))
    Object.values(byCol).forEach(a => a.sort((x, y) => x.row - y.row))
    const H = Math.max(...Object.values(byCol).map(a => a.length)) * 66
    const nodes: Node[] = COLS.map((label, i) => ({ id: 'col' + i, type: 'col', position: { x: XS[i], y: -60 }, data: { label }, draggable: false, selectable: false }))
    Object.entries(byCol).forEach(([col, arr]) => {
      const step = Math.max(66, H / arr.length)
      arr.forEach((e, i) => {
        const c = e.centro ? centro.get(e.centro) : undefined
        const sub = c ? (c.activos ? `Activos ${millones(c.activos)}` : c.pasivos ? `Deuda ${millones(c.pasivos)}` : c.nivel) : e.monto ? millones(e.monto) : undefined
        nodes.push({ id: e.id, type: 'ent', position: { x: XS[+col], y: i * step + (step - 66) / 2 }, data: { e, dim: !!vecinos && !vecinos.has(e.id), sel: sel === e.id, sub, semaforo: c?.semaforo } })
      })
    })
    const ids = new Set(visibles.map(e => e.id))
    const max = Math.max(...d.relaciones.map(r => r.monto || 0))
    const edges: Edge[] = d.relaciones.filter(r => tipos.has(r.tipo) && ids.has(r.origen) && ids.has(r.destino)).map((r, i) => {
      const t = TIPO_REL[r.tipo]
      const on = !vecinos || (vecinos.has(r.origen) && vecinos.has(r.destino) && (r.origen === sel || r.destino === sel))
      const w = r.monto ? 1.5 + 6 * Math.sqrt(r.monto / max) : 1.4
      return {
        id: 'e' + i, source: r.origen, target: r.destino, type: 'default',
        className: t.anim && on ? 'edge-flow' : undefined,
        style: { stroke: t.c, strokeWidth: w, opacity: on ? (r.estado === 'por confirmar' ? 0.5 : 0.85) : 0.05, strokeDasharray: t.dash },
        markerEnd: { type: MarkerType.ArrowClosed, color: t.c, width: 14, height: 14 },
        label: sel && on && r.monto ? millones(r.monto) : undefined,
        labelStyle: { fill: '#141a33', fontSize: 11, fontWeight: 600 },
        labelBgStyle: { fill: '#ffffff', fillOpacity: 0.95 }, labelBgPadding: [6, 3] as [number, number], labelBgBorderRadius: 6,
      }
    })
    return { nodes, edges }
  }, [visibles, d, tipos, vecinos, sel, centro])

  const ent = sel ? d.entidades.find(e => e.id === sel) : null
  const rels = sel ? d.relaciones.filter(r => r.origen === sel || r.destino === sel) : []
  const nombre = (id: string) => d.entidades.find(e => e.id === id)?.nombre ?? id
  const c = ent?.centro ? centro.get(ent.centro) : undefined

  return (
    <div className="flex h-screen w-full flex-col max-lg:h-[calc(100vh-52px)]">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[.05] bg-ink-950/40 px-4 py-3 sm:px-6">
        <div className="max-w-xl">
          <div className="text-[11px] font-bold uppercase tracking-[.14em] text-violeta">Mapa del fondo</div>
          <h1 className="text-lg font-extrabold text-white sm:text-xl">Cómo está estructurado y cómo se mueve el dinero</h1>
          <p className="mt-0.5 text-xs text-ink-400">Toca cualquier nodo para ver sus relaciones y montos. El grosor de cada línea es proporcional al monto.</p>
        </div>
        <div>
          <div className="flex max-w-3xl flex-wrap gap-x-4 gap-y-1.5">
            {(Object.keys(TIPO_REL) as TipoRelacion[]).map(k => {
              const on = tipos.has(k)
              return (
                <button key={k} onClick={() => setTipos(s => { const n = new Set(s); if (on) n.delete(k); else n.add(k); return n })} className={`flex items-center gap-2 rounded-lg px-2 py-1 text-left text-xs transition hover:bg-white/5 ${on ? 'text-white' : 'text-ink-400 line-through opacity-60'}`}>
                  <i className="h-[3px] w-5 rounded" style={{ background: TIPO_REL[k].c }} />{TIPO_REL[k].label}
                </button>
              )
            })}
          </div>
          <label className="mt-1.5 flex items-center gap-2 px-2 text-xs text-ink-300"><input type="checkbox" checked={todos} onChange={e => setTodos(e.target.checked)} className="accent-violeta" /> Mostrar proyectos sin cifras aún</label>
        </div>
      </div>
      <div className="relative min-h-0 flex-1">
      <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView fitViewOptions={{ padding: 0.08 }} minZoom={0.2} maxZoom={1.8}
        onNodeClick={(_, n) => n.type === 'ent' && setSel(s => (s === n.id ? null : n.id))} onPaneClick={() => setSel(null)} nodesConnectable={false} proOptions={{ hideAttribution: true }}>
        <Background color="rgba(20,26,51,.05)" gap={28} />
        <Controls showInteractive={false} position="bottom-left" />
      </ReactFlow>

      {ent && (
        <aside className="absolute bottom-4 right-4 top-4 z-10 w-[min(380px,calc(100%-2rem))] overflow-y-auto card scroll-thin p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="chip" style={{ background: TIPO_ENT[ent.tipo].c + '26', color: TIPO_ENT[ent.tipo].c }}>{TIPO_ENT[ent.tipo].label}</span>
              <h2 className="mt-2 text-xl font-bold text-white">{ent.nombre}</h2>
            </div>
            <button onClick={() => setSel(null)} className="rounded-lg p-1 text-ink-400 hover:bg-white/5 hover:text-white"><X size={18} /></button>
          </div>
          {ent.nota && <p className="mt-3 text-sm leading-relaxed text-ink-300">{ent.nota}</p>}
          {c && (
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              {[['Activos', c.activos], ['Deuda', c.pasivos], ['Neta', c.posicion_neta]].map(([l, v]) => (
                <div key={l as string} className="rounded-xl bg-ink-950/60 p-2"><div className="text-[10px] uppercase tracking-wider text-ink-400">{l}</div><div className="num text-sm font-bold text-white">{millones(v as number)}</div></div>
              ))}
            </div>
          )}
          {c && <Link to={`/proyectos/${c.id}`} className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-cian hover:underline">Abrir tablero del proyecto <ArrowUpRight size={14} /></Link>}
          <div className="mt-5 text-[11px] font-bold uppercase tracking-wider text-ink-400">Relaciones ({rels.length})</div>
          <ul className="mt-2 space-y-2">
            {rels.map((r, i) => <RelItem key={i} r={r} sel={sel!} nombre={nombre} onGo={setSel} />)}
          </ul>
        </aside>
      )}
      </div>
    </div>
  )
}

function RelItem({ r, sel, nombre, onGo }: { r: Relacion; sel: string; nombre: (id: string) => string; onGo: (id: string) => void }) {
  const t = TIPO_REL[r.tipo]; const otro = r.origen === sel ? r.destino : r.origen
  const dir = r.origen === sel ? '→' : '←'
  return (
    <li className="rounded-xl border border-white/[.05] bg-ink-950/50 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="chip" style={{ background: t.c + '22', color: t.c }}>{t.label}</span>
        {r.monto ? <span className="num text-sm font-bold text-white">{millones(r.monto)}</span> : null}
      </div>
      <button onClick={() => onGo(otro)} className="mt-1.5 text-left text-sm font-semibold text-white hover:text-cian">{dir} {nombre(otro)}</button>
      {r.descripcion && <p className="mt-1 text-xs leading-relaxed text-ink-400">{r.descripcion}</p>}
      {r.estado === 'por confirmar' && <div className="mt-1.5"><Chip tone="ambar">Por confirmar</Chip></div>}
    </li>
  )
}
