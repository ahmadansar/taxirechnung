import { describe, expect, it } from 'vitest'
import { calcTotals } from '../money'
import { isMultiRide, periodLabel, rideLabel, ridePeriod } from '../rides'
import type { InvoiceItem } from '../types'

const ride = (date: string, gross: number, rate: 7 | 19, from = 'A', to = 'B', km: number | null = null): InvoiceItem => ({
  description: 'Taxifahrt', quantity: 1, unit_price_gross: gross, vat_rate: rate, ride: { date, from, to, km },
})

describe('collective invoice (Sammelrechnung)', () => {
  const items = [ride('2026-12-03', 2480, 7, 'Esslingen', 'Flughafen', 18), ride('2026-12-01', 2610, 7), ride('2026-12-05', 9500, 19), { description: 'Wartezeit', quantity: 2, unit_price_gross: 410, vat_rate: 7 as const }]
  it('service period runs from the first to the last ride', () => {
    expect(ridePeriod(items)).toEqual({ start: '2026-12-01', end: '2026-12-05' })
    expect(periodLabel({ start: '2026-12-01', end: '2026-12-05' })).toBe('01.12.2026 – 05.12.2026')
    expect(periodLabel({ start: '2026-12-01', end: '2026-12-01' })).toBe('01.12.2026')
  })
  it('each ride line shows date, route and km', () => {
    expect(rideLabel(items[0])).toBe('03.12.2026 · Esslingen → Flughafen · 18 km')
    expect(rideLabel(items[3])).toBe('')
  })
  it('totals add up per VAT rate across all rides', () => {
    const t = calcTotals(items, false)
    expect(t.gross).toBe(2480 + 2610 + 9500 + 820)
    expect(t.lines.map((l) => l.rate)).toEqual([7, 19])
    expect(t.net + t.vat).toBe(t.gross)
  })
  it('detects collective invoices', () => {
    expect(isMultiRide({ items })).toBe(true)
    expect(isMultiRide({ items: [items[3]] })).toBe(false)
  })
})
