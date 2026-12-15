import { useState } from 'react'
import { FileSpreadsheet, X as XIcon } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { fechaLarga, leerPendientes, pesos, type FilaImport, type Tesoreria } from '../lib/tesoreria'

/** Carga el archivo de pendientes semanales (FECHA VENCIMIENTO, DETALLE, CENTRO DE COSTO, CONCEPTO, VALOR A PAGAR, OBSERVACION). */
export default function ImportarExcel({ t, empresa, cerrar, listo }: { t: Tesoreria; empresa?: string; cerrar: () => void; listo: (msg: string) => void }) {
  const [emp, setEmp] = useState(empresa ?? t.empresas[0]?.id ?? '')
  const [cuenta, setCuenta] = useState('')
  const [anio, setAnio] = useState(new Date().getFullYear())
  const [archivo, setArchivo] = useState<File | null>(null)
  const [filas, setFilas] = useState<FilaImport[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  const leer = async (file: File, a = anio) => {
    setError(null); setArchivo(file)
    try {
      const { default: readXlsxFile } = await import('read-excel-file/browser')
      const hojas = await readXlsxFile(file)
      let leidas: FilaImport[] | null = null
      let ultimoError = ''
      for (const h of hojas) {
        try { leidas = leerPendientes(h.data as unknown[][], a); break } catch (e) { ultimoError = (e as Error).message }
      }
      if (!leidas) throw new Error(ultimoError)
      const clave = (f: { fecha: string | null; detalle: string; valor: number | null }) => `${f.fecha}|${f.detalle.trim().toLowerCase()}|${Math.round(f.valor ?? 0)}`
      const existentes = new Set(t.movimientos.map(clave))
      setFilas(leidas.map(f => ({ ...f, duplicado: existentes.has(clave(f)) })))
    } catch (e) { setFilas(null); setError((e as Error).message) }
  }

  const validas = (filas ?? []).filter(f => f.fecha && f.valor && !f.duplicado)
  const importar = async () => {
    setGuardando(true)
    const { error } = await supabase!.from('movimientos').insert(validas.map(f => ({
      empresa_id: emp, cuenta_id: cuenta || null, tipo: 'egreso', fecha: f.fecha, detalle: f.detalle, centro_costo: f.centro_costo,
      concepto: f.concepto, valor: f.valor, observacion: f.observacion, origen: `excel ${archivo?.name ?? ''}`.trim(),
    })))
    setGuardando(false)
    if (error) setError(error.message)
    else listo(`Se importaron ${validas.length} pagos del archivo ${archivo?.name}. Quedan por aprobar.`)
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[#141a33]/30 p-4 backdrop-blur-sm" onClick={cerrar}>
      <div className="card flex max-h-[90vh] w-full max-w-4xl flex-col p-6" onClick={e => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between"><h3 className="flex items-center gap-2 text-lg font-bold text-white"><FileSpreadsheet size={18} /> Importar pendientes desde Excel</h3><button onClick={cerrar} className="ico"><XIcon size={16} /></button></div>
        <p className="mb-4 text-sm text-ink-300">El archivo debe tener una fila de títulos con FECHA y VALOR (y si las tiene, DETALLE, CENTRO DE COSTO, CONCEPTO y OBSERVACIÓN). Los pagos que ya están cargados con la misma fecha, detalle y valor no se repiten.</p>
        <div className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
          <label className="lbl">Empresa<select className="inp" value={emp} onChange={e => { setEmp(e.target.value); setCuenta('') }}>{t.empresas.filter(e => e.activa).map(e => <option key={e.id} value={e.id}>{e.sigla}</option>)}</select></label>
          <label className="lbl">Banco<select className="inp" value={cuenta} onChange={e => setCuenta(e.target.value)}><option value="">Principal</option>{t.cuentas.filter(c => c.empresa_id === emp).map(c => <option key={c.id} value={c.id}>{c.banco}</option>)}</select></label>
          <label className="lbl">Año para fechas sin año<input type="number" className="inp" value={anio} onChange={e => { const a = +e.target.value; setAnio(a); if (archivo) leer(archivo, a) }} /></label>
          <label className="lbl">Archivo (.xlsx)<input type="file" accept=".xlsx" className="inp file:mr-2 file:rounded-md file:border-0 file:bg-violeta/30 file:px-2 file:text-white" onChange={e => e.target.files?.[0] && leer(e.target.files[0])} /></label>
        </div>
        {error && <p className="mt-3 text-sm text-rosa">{error}</p>}
        {filas && (
          <div className="mt-4 min-h-0 flex-1 overflow-auto rounded-xl border border-white/[.06]">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-ink-900"><tr className="text-left text-ink-400">{['Fecha', 'Detalle', 'Centro', 'Concepto', 'Valor', ''].map(h => <th key={h} className="px-2 py-2">{h}</th>)}</tr></thead>
              <tbody>{filas.map((f, i) => {
                const problema = !f.fecha ? `No entendí la fecha “${f.fechaTexto}”` : !f.valor ? 'Sin valor' : f.duplicado ? 'Ya está cargado' : null
                return (
                  <tr key={i} className={`border-t border-white/[.04] ${problema ? 'opacity-50' : ''}`}>
                    <td className="whitespace-nowrap px-2 py-1.5">{f.fecha ? fechaLarga(f.fecha) : f.fechaTexto}</td>
                    <td className="px-2 py-1.5 text-white">{f.detalle}</td>
                    <td className="px-2 py-1.5">{f.centro_costo}</td>
                    <td className="px-2 py-1.5">{f.concepto}</td>
                    <td className="num whitespace-nowrap px-2 py-1.5 text-right">{pesos(f.valor)}</td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-ambar">{problema}</td>
                  </tr>
                )
              })}</tbody>
            </table>
          </div>
        )}
        <div className="mt-5 flex items-center justify-between gap-2">
          <div className="text-sm text-ink-300">{filas && `${validas.length} de ${filas.length} filas se van a importar · ${pesos(validas.reduce((a, f) => a + (f.valor ?? 0), 0))}`}</div>
          <div className="flex gap-2"><button className="btn" onClick={cerrar}>Cancelar</button><button className="btn btn-pri" disabled={!validas.length || guardando} onClick={importar}>{guardando ? 'Importando…' : 'Importar'}</button></div>
        </div>
      </div>
    </div>
  )
}
