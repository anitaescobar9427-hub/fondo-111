import { createContext, useContext } from 'react'
import type { FondoData } from './types'
export const DataCtx = createContext<FondoData | null>(null)
export function useFondo() {
  const d = useContext(DataCtx)
  if (!d) throw new Error('Sin datos')
  return d
}
