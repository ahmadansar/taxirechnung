// Collective invoice (Sammelrechnung): several rides, each line with its own date and route.
import { fmtDate } from './money'
import type { Invoice, InvoiceItem } from './types'

export const isMultiRide = (inv: Pick<Invoice, 'items'>) => inv.items.some((it) => !!it.ride)

/** "02.12.2026 · Esslingen → Flughafen · 12 km" */
export function rideLabel(it: InvoiceItem): string {
  const r = it.ride
  if (!r) return ''
  const route = [r.from, r.to].filter((x) => x && x.trim()).join(' → ')
  return [fmtDate(r.date), route, r.km != null ? `${String(r.km).replace('.', ',')} km` : ''].filter(Boolean).join(' · ')
}

/** First and last ride date (service period, § 14 Abs. 4 Nr. 6 UStG) */
export function ridePeriod(items: InvoiceItem[]): { start: string; end: string } | null {
  const dates = items.map((it) => it.ride?.date).filter((d): d is string => !!d).sort()
  return dates.length ? { start: dates[0], end: dates[dates.length - 1] } : null
}

export const periodLabel = (p: { start: string; end: string }) => (p.start === p.end ? fmtDate(p.start) : `${fmtDate(p.start)} – ${fmtDate(p.end)}`)
