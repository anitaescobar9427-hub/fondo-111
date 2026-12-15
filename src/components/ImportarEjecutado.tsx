import { useState } from 'react'
import { FileCheck2, X as XIcon } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { claveEjecutado, fechaLarga, leerEjecutado, pesos, type FilaEjecutado, type Tesoreria } from '../lib/tesoreria'

/** Carga el archivo diario de lo ejecutado (hoja BASE DE DATOS) y lo cruza con los pagos programados. */
export default function ImportarEjecutado({ t, empresa, cerrar, listo }: { t: Tesoreria; empresa?: string; cerrar: () => void; listo: (msg: string) => void }) {
  const activas = t.empresas.filter(e => e.activa)
  const [emp, setEmp] = useState(empresa && activas.some(e => e.id === empresa) ? empresa : activas[0]?.id ?? '')
  const [archivo, setArchivo] = useState<File | null>(null)
  const [hoja, setHoja] = useState('')
  const [filas, setFilas] = useState<FilaEjecutado[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  const leer = async (file: File, e = emp) => {
    setError(null); setArchivo(file); setFilas(null)
    try {
      const { default: readXlsxFile } = await import('read-excel-file/browser')
      const hojas = await readXlsxFile(file)
      const h = hojas.find(x => /base de datos/i.test(x.sheet)) ?? hojas.find(x => {
        const t0 = (x.data[0] ?? []).map(c => String(c ?? '').toUpperCase())
        return t0.some(c => c.includes('CAJA')) && t0.some(c => c.includes('VALOR'))
      })
      if (!h) throw new Error('No encontré la hoja BASE DE DATOS (o una hoja con FECHA, VALOR y CAJA-BANCO en la primera fila).')
      setHoja(h.sheet)
      const existentes = new Set(t.ejecutados.map(x => claveEjecutado(x)))
      const vistas = new Map<string, number>()
      setFilas(leerEjecutado(h.data as unknown[][], e, t.cuentas).map(f => {
        // Una fila es repetida si ya está cargada; dos filas iguales dentro del archivo se respetan
        const n = (vistas.get(f.clave) ?? 0) + 1; vistas.set(f.clave, n)
        const yaHay = t.ejecutados.filter(x => claveEjecutado(x) === f.clave).length
        return { ...f, duplicado: existentes.has(f.clave) && n <= yaHay }
      }))
    } catch (err) { setError((err as Error).message) }
  }

  const nuevas = (filas ?? []).filter(f => !f.duplicado)
  const sinBanco = [...new Set(nuevas.filter(f => !f.cuenta_id).map(f => f.banco_texto ?? '(vacío)'))]
  const importar = async () => {
    setGuardando(true); setError(null)
    const origen = `${archivo?.name ?? 'archivo'} · ${new Date().toLocaleDateString('es-CO')}`
    for (let i = 0; i < nuevas.length; i += 500) {
      const { error } = await supabase!.from('ejecutados').insert(nuevas.slice(i, i + 500).map(({ clave: _c, duplicado: _d, ...f }) => ({ ...f, origen })))
      if (error) { setGuardando(false); setError(error.message); return }
    }
    const { data: n, error } = await supabase!.rpc('conciliar_ejecutados')
    setGuardando(false)
    if (error) setError(error.message)
    else listo(`Se cargaron ${nuevas.length} movimientos ejecutados de ${archivo?.name}. ${n ? `${n} pagos programados quedaron conciliados como pagados.` : 'Ningún pago programado coincidió por valor y fecha.'}`)
  }
  const rango = nuevas.length ? `${fechaLarga(nuevas.reduce((a, f) => f.fecha < a ? f.fecha : a, nuevas[0].fecha))} a ${fechaLarga(nuevas.reduce((a, f) => f.fecha > a ? f.fecha : a, nuevas[0].fecha))}` : ''

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[#141a33]/30 p-4 backdrop-blur-sm" onClick={cerrar}>
      <div className="card flex max-h-[90vh] w-full max-w-5xl flex-col p-6" onClick={e => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between"><h3 className="flex items-center gap-2 text-lg font-bold text-white"><FileCheck2 size={18} /> Cargar lo ejecutado</h3><button onClick={cerrar} className="ico"><XIcon size={16} /></button></div>
        <p className="mb-4 text-sm text-ink-300">Sube el archivo de base de datos de pagos de la empresa (el que se alimenta a diario). Se lee la hoja BASE DE DATOS, solo se agregan los movimientos nuevos y luego se cruzan con los pagos programados: si coinciden el valor y la fecha, el pago queda como pagado.</p>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <label className="lbl">Empresa<select className="inp" value={emp} onChange={e => { setEmp(e.target.value); if (archivo) leer(archivo, e.target.value) }}>{activas.map(e => <option key={e.id} value={e.id}>{e.sigla}</option>)}</select></label>
          <label className="lbl">Archivo (.xlsx)<input type="file" accept=".xlsx" className="inp file:mr-2 file:rounded-md file:border-0 file:bg-violeta/30 file:px-2 file:text-white" onChange={e => e.target.files?.[0] && leer(e.target.files[0])} /></label>
        </div>
        {error && <p className="mt-3 text-sm text-rosa">{error}</p>}
        {filas && (
          <>
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
              <Dato k="Hoja leída" v={hoja} />
              <Dato k="Movimientos nuevos" v={`${nuevas.length} de ${filas.length}`} />
              <Dato k="Salidas nuevas" v={pesos(-nuevas.filter(f => f.valor < 0).reduce((a, f) => a + f.valor, 0))} />
              <Dato k="Entradas nuevas" v={pesos(nuevas.filter(f => f.valor > 0).reduce((a, f) => a + f.valor, 0))} />
            </div>
            {rango && <p className="mt-2 text-xs text-ink-400">Fechas nuevas: {rango}</p>}
            {sinBanco.length > 0 && <p className="mt-2 text-xs text-ambar">Bancos que no reconozco (se cargan sin banco): {sinBanco.join(', ')}</p>}
            <div className="mt-3 min-h-0 flex-1 overflow-auto rounded-xl border border-white/[.06]">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-ink-900"><tr className="text-left text-ink-400">{['Fecha', 'Descripción', 'Centro', 'Banco', 'Valor', ''].map(h => <th key={h} className="px-2 py-2">{h}</th>)}</tr></thead>
                <tbody>{[...filas].reverse().slice(0, 300).map((f, i) => (
                  <tr key={i} className={`border-t border-white/[.04] ${f.duplicado ? 'opacity-40' : ''}`}>
                    <td className="whitespace-nowrap px-2 py-1.5">{fechaLarga(f.fecha)}</td>
                    <td className="px-2 py-1.5 text-white">{f.descripcion}</td>
                    <td className="px-2 py-1.5">{f.centro_costo}</td>
                    <td className="px-2 py-1.5">{t.cuentas.find(c => c.id === f.cuenta_id)?.banco ?? <span className="text-ambar">{f.banco_texto ?? 'sin banco'}</span>}</td>
                    <td className={`num whitespace-nowrap px-2 py-1.5 text-right ${f.valor > 0 ? 'text-esmeralda' : ''}`}>{pesos(f.valor, true)}</td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-ink-400">{f.duplicado ? 'ya cargado' : f.nota}</td>
                  </tr>))}</tbody>
              </table>
            </div>
            <p className="mt-1 text-[11px] text-ink-400">Se muestran los 300 más recientes.</p>
          </>
        )}
        <div className="mt-4 flex justify-end gap-2"><button className="btn" onClick={cerrar}>Cancelar</button><button className="btn btn-pri" disabled={!nuevas.length || guardando} onClick={importar}>{guardando ? 'Cargando…' : `Cargar ${nuevas.length || ''} movimientos`}</button></div>
      </div>
    </div>
  )
}

const Dato = ({ k, v }: { k: string; v: string }) => <div className="rounded-xl border border-white/[.06] bg-ink-950/40 px-3 py-2"><div className="text-[11px] text-ink-400">{k}</div><div className="num mt-0.5 font-semibold text-white">{v}</div></div>
