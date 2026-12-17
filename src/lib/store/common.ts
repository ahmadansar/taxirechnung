import { appBaseUrl } from '../native'
import { calcTotals } from '../money'
import type { Company, Invoice, InvoiceDraft } from '../types'

export const uid = () =>
  (crypto as Crypto & { randomUUID?: () => string }).randomUUID?.() ??
  'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36)

export function randomToken() {
  const b = new Uint8Array(18)
  crypto.getRandomValues(b)
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
}

/** Public link the customer opens to pay (works for any host / sub-folder). */
export function payLinkFor(token: string) {
  return `${appBaseUrl()}?pay=${token}`
}

export const formatInvoiceNumber = (prefix: string, year: string, n: number) =>
  `${prefix ? prefix + '-' : ''}${year}-${String(n).padStart(4, '0')}`

export const formatCustomerNumber = (n: number) => `K-${String(n).padStart(4, '0')}`

// ── Tidy text before saving: no leading/trailing or double spaces ("Rennfeldstr.33 ," → "Rennfeldstr.33,") ──
/** single-line text: tabs → space, runs of spaces → one, trimmed */
export const tidy = (s: string) => s.replace(/[\t ]+/g, ' ').trim()
/** multi-line text (notes): the same per line, line breaks kept */
export const tidyLines = (s: string) => s.split('\n').map((l) => l.replace(/[\t ]+/g, ' ').trimEnd()).join('\n').trim()

/** tidies every string field of a flat object; `multi` = fields with line breaks, `skip` = left as they are */
export function tidyRecord<T extends object>(o: T, multi: string[] = [], skip: string[] = []): T {
  const out = { ...o } as Record<string, unknown>
  for (const [k, v] of Object.entries(out)) {
    if (typeof v !== 'string' || skip.includes(k)) continue
    out[k] = multi.includes(k) ? tidyLines(v) : tidy(v)
  }
  return out as T
}
export const tidyCompany = <T extends object>(c: T) => tidyRecord(c, ['footer_note'], ['logo_data_url'])
export const tidyCustomer = <T extends object>(c: T) => tidyRecord(c, ['notes'])

/** Builds a complete invoice object (without number) from a draft. */
export function buildInvoice(draft: InvoiceDraft, company: Company): Omit<Invoice, 'number'> {
  // tidy everything that ends up on the invoice (also older company data saved before tidying existed)
  const items = draft.items.map((it) => ({
    ...it,
    description: tidy(it.description),
    ...(it.ride ? { ride: { ...it.ride, from: tidy(it.ride.from ?? ''), to: tidy(it.ride.to ?? '') } } : {}),
  }))
  return {
    ...draft,
    customer: draft.customer ? tidyCustomer(draft.customer) : draft.customer,
    trip: tidyRecord(draft.trip),
    items,
    reference: tidy(draft.reference ?? ''),
    notes: tidyLines(draft.notes ?? ''),
    id: uid(),
    company_id: company.id,
    status: 'issued',
    seller: tidyCompany({ ...company }),
    totals: calcTotals(items, company.small_business),
    created_at: new Date().toISOString(),
  }
}

export function buildStorno(orig: Invoice, issueDate: string): InvoiceDraft {
  return {
    customer_id: orig.customer_id,
    kind: 'storno',
    storno_of: orig.id,
    storno_of_number: orig.number,
    issue_date: issueDate,
    due_date: null,
    customer: orig.customer,
    trip: orig.trip,
    items: orig.items.map((it) => ({ ...it, quantity: -it.quantity })),
    payment_method: orig.payment_method,
    paid: false,
    paid_at: null,
    reference: orig.reference,
    notes: `Stornierung der Rechnung Nr. ${orig.number} vom ${orig.issue_date.split('-').reverse().join('.')}`,
  }
}
