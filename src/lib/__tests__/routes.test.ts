import { describe, expect, it } from 'vitest'
import { frequentRoutes } from '../routes'
import type { Invoice } from '../types'

const inv = (from: string, to: string, km: number | null, extra: Partial<Invoice> = {}) =>
  ({ kind: 'invoice', status: 'issued', items: [], trip: { from, to, km }, ...extra }) as unknown as Invoice

describe('frequentRoutes', () => {
  it('counts routes case/space-insensitively, newest km first, skips cancelled and empty', () => {
    const list = [
      inv('Bahnhof  Esslingen', 'Flughafen', 14),
      inv('bahnhof esslingen', 'flughafen', 12),
      inv('Klinikum', 'Markt', 3),
      inv('Klinikum', 'Markt', 3, { status: 'cancelled' } as Partial<Invoice>),
      inv('', 'Markt', null),
    ]
    const r = frequentRoutes(list)
    expect(r[0]).toMatchObject({ from: 'Bahnhof Esslingen', to: 'Flughafen', km: 14, count: 2 })
    expect(r[1]).toMatchObject({ from: 'Klinikum', count: 1 })
    expect(r).toHaveLength(2)
  })
})
