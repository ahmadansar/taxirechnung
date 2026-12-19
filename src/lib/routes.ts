import type { Invoice } from './types'

export interface FrequentRoute {
  from: string
  to: string
  km: number | null
  count: number
}

const norm = (s: string) => s.trim().replace(/\s+/g, ' ')

/** Most driven routes (from → to) of past invoices, newest km wins. Used as one-tap chips on a new invoice. */
export function frequentRoutes(invoices: Invoice[], max = 4): FrequentRoute[] {
  const map = new Map<string, FrequentRoute>()
  // invoices come newest first: the first km seen for a route is the latest one
  for (const inv of invoices) {
    if (inv.kind !== 'invoice' || inv.status === 'cancelled') continue
    const trips = inv.items.some((it) => it.ride)
      ? inv.items.flatMap((it) => (it.ride ? [{ from: it.ride.from, to: it.ride.to, km: it.ride.km ?? null }] : []))
      : [{ from: inv.trip.from, to: inv.trip.to, km: inv.trip.km ?? null }]
    for (const tr of trips) {
      const from = norm(tr.from ?? '')
      const to = norm(tr.to ?? '')
      if (!from || !to) continue
      const key = `${from.toLowerCase()}→${to.toLowerCase()}`
      const r = map.get(key)
      if (r) {
        r.count++
        if (r.km == null) r.km = tr.km
      } else map.set(key, { from, to, km: tr.km, count: 1 })
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count).slice(0, max)
}
