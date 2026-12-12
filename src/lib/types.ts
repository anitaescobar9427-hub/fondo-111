export type SerieKey =
  | 'ingresos' | 'costos_variables' | 'gastos_fijos' | 'egresos' | 'ebitda' | 'capex'
  | 'servicio_deuda' | 'intereses' | 'amortizacion' | 'impuestos' | 'flujo_libre' | 'flujo_acumulado'

export interface Centro {
  id: string
  nombre: string
  nivel: string
  region?: string | null
  empresa?: string | null
  sector?: string | null
  etapa?: string | null
  responsable?: string | null
  tesis?: string | null
  activos: number
  pasivos: number
  posicion_neta: number
  cobertura: number | null
  semaforo: string | null
  flujo_12m: number
  rol: string | null
  orden: number
  carpeta?: string | null
  series: Partial<Record<SerieKey, number[]>>
  /** Datos reales cargados (mismo largo que meses). Vacío hasta que se registren. */
  real?: Partial<Record<SerieKey, (number | null)[]>>
  lineas_ingreso: { concepto: string; valores: number[] }[]
  balance: { concepto: string; valor: number }[]
}

export interface Deuda {
  id: string | null
  centro: string
  tipo: string | null
  acreedor: string
  monto: number
  saldo: number
  tasa_mensual: number | null
  fecha_inicio: string | null
  plazo: number | null
  notas: string | null
}

export type TipoEntidad = 'fondo' | 'vehiculo' | 'socio' | 'tercero' | 'proyecto' | 'acreedor' | 'contraparte'
export interface Entidad {
  id: string; nombre: string; tipo: TipoEntidad; col: number; row: number
  nota?: string | null; centro?: string | null; monto?: number | null
}
export type TipoRelacion = 'propiedad' | 'gestion' | 'deuda' | 'especie' | 'caja' | 'aporte' | 'prestamo'
export interface Relacion {
  origen: string; destino: string; tipo: TipoRelacion; monto?: number | null
  descripcion?: string | null; estado?: string
}

export interface FondoData {
  corte: string
  fuente: string
  meses: string[]
  centros: Centro[]
  deudas: Deuda[]
  entidades: Entidad[]
  relaciones: Relacion[]
  carpeta_raiz: string
}
