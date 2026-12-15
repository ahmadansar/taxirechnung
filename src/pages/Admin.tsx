// Operator: approve new taxi companies before they can use the app.
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useConfirm } from '../components/Confirm'
import { Badge, Button, Card, Empty, ErrorText, Page, Section, TopBar } from '../components/ui'
import { useI18n } from '../lib/i18n'
import { fmtDate } from '../lib/money'
import { useSession } from '../lib/session'
import { store } from '../lib/store'
import type { AdminCompany } from '../lib/types'

export const adminKey = ['admin-companies'] as const
export const useAdminCompanies = (enabled: boolean) =>
  useQuery({ queryKey: adminKey, queryFn: () => store.adminCompanies!(), enabled: enabled && !!store.adminCompanies, refetchInterval: 60_000 })

export default function AdminPage() {
  const { t, te } = useI18n()
  const { isAdmin, company, refresh } = useSession()
  const qc = useQueryClient()
  const q = useAdminCompanies(isAdmin)
  const { ask, dialog } = useConfirm()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  // link from the registration e-mail: …/#/admin?c=<company id> → highlight that company
  const [params] = useSearchParams()
  const focus = params.get('c')
  useEffect(() => {
    if (focus && q.data) document.getElementById(`co-${focus}`)?.scrollIntoView({ block: 'center' })
  }, [focus, q.data])

  if (!isAdmin) return <Empty>{t('noResults')}</Empty>

  async function act(c: AdminCompany, what: 'approve' | 'block' | 'reject') {
    setError('')
    if (what === 'reject' && !(await ask(`${c.name}: ${t('adminRejectConfirm')}`, t('adminReject')))) return
    if (what === 'block' && !(await ask(`${c.name}: ${t('adminBlockConfirm')}`, t('adminBlock')))) return
    setBusy(c.id)
    try {
      if (what === 'reject') await store.adminReject!(c.id)
      else await store.adminSetApproved!(c.id, what === 'approve')
      await qc.invalidateQueries({ queryKey: adminKey })
      if (c.id === company?.id) await refresh()
    } catch (e) {
      setError(te(e))
    } finally {
      setBusy('')
    }
  }

  const list = q.data ?? []
  const pending = list.filter((c) => !c.approved_at)
  const approved = list.filter((c) => c.approved_at)
  const row = (c: AdminCompany) => (
    <Card key={c.id} className={`space-y-2 ${c.id === focus ? 'ring-2 ring-accent' : ''}`} data-testid={`co-${c.id}`}>
      <span id={`co-${c.id}`} />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold">{c.name}</p>
          <p className="text-sm text-muted">
            {c.owner_name} · {c.city}
          </p>
        </div>
        {c.approved_at ? <Badge tone="ok">✓ {fmtDate(c.approved_at)}</Badge> : <Badge tone="warn">{t('adminPending')}</Badge>}
      </div>
      <p className="text-sm">
        {t('adminLogin')}: <b>{c.login_email}</b>
        {c.phone && ` · ${c.phone}`}
        <br />
        {c.tax_number && `St.-Nr. ${c.tax_number} `}
        {c.vat_id && `USt-IdNr. ${c.vat_id}`}
        <br />
        <span className="text-muted">
          {t('adminRegistered')} {fmtDate(c.created_at)} · {c.invoice_count} {t('invoicesCount')}
        </span>
      </p>
      {c.approved_at ? (
        <Button variant="secondary" block disabled={busy === c.id} onClick={() => act(c, 'block')}>
          {t('adminBlock')}
        </Button>
      ) : (
        <div className={c.invoice_count ? '' : 'grid grid-cols-2 gap-2'}>
          {!c.invoice_count && (
            <Button variant="secondary" disabled={busy === c.id} onClick={() => act(c, 'reject')}>
              {t('adminReject')}
            </Button>
          )}
          <Button block={!!c.invoice_count} disabled={busy === c.id} onClick={() => act(c, 'approve')} data-testid="approve">
            ✓ {t('adminApprove')}
          </Button>
        </div>
      )}
    </Card>
  )

  return (
    <>
      <TopBar title={t('adminTitle')} back="/settings" />
      <Page>
        <ErrorText>{error}</ErrorText>
        {q.isLoading ? (
          <Empty>{t('loading')}</Empty>
        ) : (
          <div className="space-y-6">
            <Section title={`${t('adminPendingList')} (${pending.length})`}>
              <div className="space-y-3">{pending.length ? pending.map(row) : <Empty>{t('adminNonePending')}</Empty>}</div>
            </Section>
            <Section title={`${t('adminApprovedList')} (${approved.length})`}>
              <div className="space-y-3">{approved.map(row)}</div>
            </Section>
          </div>
        )}
      </Page>
      {dialog}
    </>
  )
}
