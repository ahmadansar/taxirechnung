import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ApprovalOverlay, fmtTime } from '../components/BankConnection'
import { InvoiceRow, isOpen } from '../components/InvoiceRow'
import { IconBank, IconDoc, IconDownload, IconPlus, IconUsers } from '../components/icons'
import { Card, Empty, Page, Section } from '../components/ui'
import { exportInvoicesCsv } from '../lib/exportCsv'
import { downloadBlob } from '../lib/share'
import type { ReactNode } from 'react'
import { backupDue, downloadFullBackup } from '../lib/backup'
import { useI18n } from '../lib/i18n'
import { fmtDate, fmtEUR, todayISO } from '../lib/money'
import { keys, useBankConnection, useCustomers, useInvoices } from '../lib/queries'
import { daysOverdue, levelTitle, nextLevel, overdueByUrgency, reminderDue } from '../lib/reminder'
import { useIsOwner, useSession } from '../lib/session'
import { store } from '../lib/store'
import { guest } from '../lib/guest'
import { useAdminCompanies } from './Admin'

export default function Dashboard() {
  const { t, te, lang } = useI18n()
  const { company, setCompany, isAdmin } = useSession()
  const pendingCompanies = (useAdminCompanies(isAdmin).data ?? []).filter((c) => !c.approved_at && c.invoice_count === 0)
  const isOwner = useIsOwner()
  const qc = useQueryClient()
  const invoicesQ = useInvoices()
  const invoices = invoicesQ.data ?? null
  const customers = useCustomers().data ?? []
  const bank = useBankConnection(isOwner).data ?? null
  const [backingUp, setBackingUp] = useState(false)
  const [waiting, setWaiting] = useState(false)
  const [bankMsg, setBankMsg] = useState('')

  // regular customers = most invoiced
  const regulars = useMemo(() => {
    const count = new Map<string, number>()
    ;(invoices ?? []).forEach((i) => i.customer_id && count.set(i.customer_id, (count.get(i.customer_id) ?? 0) + 1))
    return [...customers].sort((a, b) => (count.get(b.id) ?? 0) - (count.get(a.id) ?? 0)).slice(0, 6)
  }, [invoices, customers])

  const overdue = useMemo(() => overdueByUrgency(invoices ?? []), [invoices])

  async function checkNow() {
    setWaiting(true)
    setBankMsg('')
    try {
      const r = await store.runBankSync()
      setBankMsg(r.status === 'ok' ? `${t('bankChecked')} · ${r.matched} ${t('bankFoundPaid')}` : t('bankNeedsApproval'))
    } catch (e) {
      setBankMsg(te(e))
    } finally {
      setWaiting(false)
      qc.invalidateQueries({ queryKey: keys.invoices })
      qc.invalidateQueries({ queryKey: keys.bank })
    }
  }

  const month = todayISO().slice(0, 7)
  const valid = invoices ?? []
  const monthSum = valid.filter((i) => i.issue_date.startsWith(month)).reduce((s, i) => s + i.totals.gross, 0)
  const monthCount = valid.filter((i) => i.issue_date.startsWith(month) && i.kind === 'invoice').length
  const open = valid.filter(isOpen)
  const openSum = open.reduce((s, i) => s + i.totals.gross, 0)
  const overdueSum = overdue.reduce((s, i) => s + i.totals.gross, 0)
  const paidSum = Math.max(0, monthSum - valid.filter((i) => isOpen(i) && i.issue_date.startsWith(month)).reduce((s, i) => s + i.totals.gross, 0))

  return (
    <>
      <header className="pt-safe rounded-b-[28px] bg-accent text-accent-ink">
        <div className="mx-auto max-w-2xl px-5 pb-5 pt-4">
          <div className="flex items-center justify-between gap-3">
            <h1 className="font-display min-w-0 truncate text-xl font-bold uppercase">{company?.name ?? t('appName')}</h1>
            <span className="checker shrink-0" aria-hidden="true">{Array.from({ length: 8 }, (_, k) => <i key={k} />)}</span>
          </div>
          <div className="mt-3 text-[13px] font-semibold">
            {t('thisMonth')} · {monthCount} {t('invoicesCount')}
          </div>
          <div className="font-display text-[44px] font-bold leading-[1.05] tracking-tight tabular-nums" data-testid="month-sum">{fmtEUR(monthSum)}</div>
          {monthSum > 0 && (
            <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-black/10" aria-hidden="true">
              <div className="bg-[#111]" style={{ width: `${Math.round((paidSum / (paidSum + openSum || 1)) * 100)}%` }} />
            </div>
          )}
          <Link to="/invoices/new" className="mt-4 flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-[#111] text-[17px] font-extrabold text-accent active:scale-[0.98]">
            <IconPlus /> {t('writeInvoice')}
          </Link>
        </div>
      </header>
      <Page>
        <div className="mb-4 grid grid-cols-2 gap-3">
          <Link to="/invoices?filter=open" className="rounded-[20px] border-2 border-ink/85 bg-card px-4 py-3 active:opacity-70">
            <div className="text-[12px] font-semibold text-muted">{t('openAmount')}</div>
            <div className="text-[22px] font-extrabold tabular-nums">{fmtEUR(openSum)}</div>
            <div className="text-[12px] text-muted">{open.length} {t('invoicesCount')}</div>
          </Link>
          <Link to="/invoices?filter=open" className={'rounded-[20px] border-2 bg-card px-4 py-3 active:opacity-70 ' + (overdue.length ? 'border-danger' : 'border-line')}>
            <div className={'text-[12px] font-semibold ' + (overdue.length ? 'text-danger' : 'text-muted')}>{t('overdue')}</div>
            <div className="text-[22px] font-extrabold tabular-nums">{fmtEUR(overdueSum)}</div>
            <div className="text-[12px] text-muted">{overdue.length} {t('invoicesCount')}</div>
          </Link>
        </div>

        <div className={'mb-5 grid gap-2.5 ' + (isOwner ? 'grid-cols-4' : 'grid-cols-2')}>
          <QuickAction to="/customers/new" label={t('qaCustomer')} icon={<IconUsers />} />
          <QuickAction to="/invoices" label={t('navInvoices')} icon={<IconDoc />} />
          {isOwner && <QuickAction to="/bank" label={t('qaBank')} icon={<IconBank />} />}
          {isOwner && (
            <QuickAction
              label={t('qaExport')}
              icon={<IconDownload />}
              onClick={() => downloadBlob(exportInvoicesCsv(valid), `Rechnungen_${todayISO()}.csv`)}
            />
          )}
        </div>

        {isOwner && bank?.status === 'needs_approval' && (
          <Card className="-mt-2 mb-5 border-accent bg-accent/15">
            <p className="text-[15px] font-semibold">🏦 {t('bankApprovalDue')}</p>
            <p className="mb-3 text-sm">{t('bankNeedsApproval')}</p>
            <button onClick={checkNow} className="min-h-11 w-full rounded-xl bg-accent font-semibold text-accent-ink">
              {t('bankCheckNow')}
            </button>
          </Card>
        )}
        {isOwner && bank && bank.status !== 'needs_approval' && (
          <div className="-mt-2 mb-5 flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-4 py-2.5 text-sm">
            <Link to="/settings" className="min-w-0 truncate">
              <span className={bank.status === 'ok' ? 'text-ok' : 'text-danger'}>●</span> 🏦 {t('bankAutoOn')} · {fmtTime(bank.last_sync_at, lang)}
            </Link>
            <button onClick={checkNow} className="shrink-0 font-semibold underline">
              {t('bankCheckNow')}
            </button>
          </div>
        )}
        {bankMsg && <p className="-mt-3 mb-4 px-1 text-sm text-muted">{bankMsg}</p>}
        <ApprovalOverlay show={waiting} />
        {isOwner && !guest && company && backupDue(company.last_backup_at, valid.length) && (
          <Card className="mb-5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[15px] font-semibold">💾 {t('backupDue')}</p>
              <p className="text-sm text-muted">{t('backupDueHint')}</p>
            </div>
            <button
              disabled={backingUp}
              onClick={async () => {
                setBackingUp(true)
                try {
                  await downloadFullBackup()
                  setCompany({ ...company, last_backup_at: new Date().toISOString() })
                } finally {
                  setBackingUp(false)
                }
              }}
              className="min-h-11 shrink-0 rounded-xl bg-ink px-4 text-sm font-semibold text-bg disabled:opacity-50"
            >
              {backingUp ? '…' : 'ZIP'}
            </button>
          </Card>
        )}


        {pendingCompanies.length > 0 && (
          <Link to="/admin" className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-accent bg-accent/15 px-4 py-3 text-[15px] font-semibold">
            🛡 {pendingCompanies.length} {t('adminNewRegistrations')} <span>›</span>
          </Link>
        )}

        {overdue.length > 0 && (
          <Section title={`${t('needsAttention')} (${overdue.length})`}>
            <Card className="p-0" >
              {overdue.slice(0, 5).map((i) => {
                const due = reminderDue(i)
                const days = daysOverdue(i)
                return (
                  <Link
                    key={i.id}
                    to={due ? `/invoices/${i.id}/reminder` : `/invoices/${i.id}`}
                    data-testid="overdue-row"
                    className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0 active:opacity-60"
                  >
                    <span className={'h-10 w-1.5 shrink-0 rounded-full ' + (days > 30 ? 'bg-danger' : days > 14 ? 'bg-accent' : 'bg-line')} />
                    <div className="min-w-0 flex-1">
                      <div className="flex justify-between gap-2 text-[15px] font-semibold">
                        <span className="truncate">{i.customer?.company_name || i.customer?.name || i.number}</span>
                        <span className="shrink-0 tabular-nums">{fmtEUR(i.totals.gross)}</span>
                      </div>
                      <div className="truncate text-[13px] text-muted">
                        {days} {t('daysOverdue')}
                        {(i.reminder_count ?? 0) > 0 && ` · ${i.reminder_count}× ${t('reminded')} (${fmtDate(i.last_reminder_at)})`}
                      </div>
                    </div>
                    {due && (
                      <span className="shrink-0 rounded-full bg-accent px-3 py-1.5 text-[12px] font-bold text-accent-ink">
                        {levelTitle(nextLevel(i)).replace('Zahlungserinnerung', t('reminderShort'))} ›
                      </span>
                    )}
                  </Link>
                )
              })}
            </Card>
          </Section>
        )}

        {regulars.length > 0 && (
          <Section title={t('quickActions')} right={<Link to="/customers" className="text-sm font-medium underline">{t('customers')}</Link>}>
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
              {regulars.map((c) => (
                <Link
                  key={c.id}
                  to={`/invoices/new?customer=${c.id}`}
                  className="flex min-h-12 shrink-0 items-center gap-2 rounded-full border border-line bg-card px-4 text-sm font-medium"
                >
                  <IconUsers />
                  <span className="max-w-40 truncate">{c.company_name || c.name}</span>
                </Link>
              ))}
            </div>
          </Section>
        )}

        <Section title={t('recent')} right={<Link to="/invoices" className="text-sm font-medium underline">{t('showAll')}</Link>}>
          {invoices === null ? (
            invoicesQ.isError ? <Empty>{t('loadError')}</Empty> : <Empty>{t('loading')}</Empty>
          ) : invoices.length === 0 ? (
            <Empty>{t('noInvoices')}</Empty>
          ) : (
            <Card className="p-0">
              {invoices.slice(0, 8).map((i) => (
                <InvoiceRow key={i.id} inv={i} />
              ))}
            </Card>
          )}
        </Section>
      </Page>
    </>
  )
}

function QuickAction({ to, label, icon, onClick }: { to?: string; label: string; icon: ReactNode; onClick?: () => void }) {
  const cls = 'flex min-h-[78px] flex-col items-center justify-center gap-1.5 rounded-[18px] border border-line bg-card px-1 text-[12px] font-semibold active:scale-[0.97]'
  const inner = (
    <>
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent/30 [&>svg]:h-5 [&>svg]:w-5">{icon}</span>
      <span className="max-w-full truncate">{label}</span>
    </>
  )
  return to ? <Link to={to} className={cls}>{inner}</Link> : <button type="button" onClick={onClick} className={cls}>{inner}</button>
}
