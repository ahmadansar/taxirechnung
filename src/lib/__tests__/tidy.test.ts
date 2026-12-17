import { describe, expect, it } from 'vitest'
import { buildInvoice, tidy, tidyCompany, tidyLines } from '../store/common'
import type { Company, InvoiceDraft } from '../types'

describe('tidy', () => {
  it('removes extra spaces', () => {
    expect(tidy('  Rennfeldstr.33 ')).toBe('Rennfeldstr.33')
    expect(tidy('Inh. Luqman  mubashar')).toBe('Inh. Luqman mubashar')
    expect(tidy('212\t /236')).toBe('212 /236')
  })
  it('keeps line breaks in notes', () => {
    expect(tidyLines('  Danke!  \n  Bis bald   gern ')).toBe('Danke!\n Bis bald gern')
  })
  it('leaves the logo alone', () => {
    const c = tidyCompany({ name: ' Taxi  A ', logo_data_url: 'data:x  y' })
    expect(c).toEqual({ name: 'Taxi A', logo_data_url: 'data:x  y' })
  })
  it('tidies what goes on the invoice, even old company data', () => {
    const company = { id: 'c', name: 'Taxi Pforzheim', street: 'Rennfeldstr.33 ', small_business: false } as unknown as Company
    const draft = {
      customer_id: null, kind: 'invoice', storno_of: null, storno_of_number: null, issue_date: '2026-12-17', due_date: null,
      payment_method: 'cash', paid: true, paid_at: '2026-12-17', reference: ' ', notes: ' Danke ',
      customer: { company_name: 'Lebenshilfe ', name: 'z. Hd.  X', street: '', zip: ' 75181', city: 'Pforzheim', email: '', vat_id: '' },
      trip: { date: '2026-12-17', time: '', from: ' A ', to: 'B  ', km: 3, within_municipality: false, vehicle_plate: 'PF  AC 236', driver: '', passengers: null },
      items: [{ description: ' Taxifahrt ', quantity: 1, unit_price_gross: 1000, vat_rate: 7, ride: { date: '2026-12-17', from: ' X ', to: 'Y ', km: 3 } }],
    } as unknown as InvoiceDraft
    const inv = buildInvoice(draft, company)
    expect(inv.seller.street).toBe('Rennfeldstr.33')
    expect(inv.customer?.zip).toBe('75181')
    expect(inv.customer?.name).toBe('z. Hd. X')
    expect(inv.trip.vehicle_plate).toBe('PF AC 236')
    expect(inv.items[0].description).toBe('Taxifahrt')
    expect(inv.items[0].ride).toEqual({ date: '2026-12-17', from: 'X', to: 'Y', km: 3 })
    expect(inv.notes).toBe('Danke')
    expect(inv.totals.gross).toBe(1000)
  })
})
