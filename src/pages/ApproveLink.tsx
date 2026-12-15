// Page behind the one-time link in the operator's e-mail: approve or reject a new company without logging in.
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useConfirm } from '../components/Confirm'
import { Button, Card, Empty, ErrorText, Page, TopBar } from '../components/ui'
import { useI18n } from '../lib/i18n'
import { fmtDate } from '../lib/money'
import { store } from '../lib/store'
import type { ApprovalInfo } from '../lib/types'

export default function ApproveLinkPage() {
  const { t, te } = useI18n()
  const [params] = useSearchParams()
  const token = params.get('t') ?? ''
  const [info, setInfo] = useState<ApprovalInfo | null | undefined>(undefined)
  const [done, setDone] = useState<'approved' | 'rejected' | ''>('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { ask, dialog } = useConfirm()

  useEffect(() => {
    if (!store.approvalInfo || token.length < 40) return setInfo(null)
    store.approvalInfo(token).then(setInfo).catch(() => setInfo(null))
  }, [token])

  async function decide(approve: boolean) {
    if (!approve && !(await ask(`${info?.name}: ${t('adminRejectConfirm')}`, t('adminReject')))) return
    setBusy(true)
    setError('')
    try {
      setDone(await store.approveWithToken!(token, approve))
    } catch (e) {
      setError(te(e))
    } finally {
      setBusy(false)
    }
  }

  const row = (label: string, value?: string | null) =>
    value ? (
      <div className="flex justify-between gap-3 border-b border-line py-1.5 last:border-0">
        <span className="text-muted">{label}</span>
        <span className="text-right font-medium">{value}</span>
      </div>
    ) : null

  return (
    <>
      <TopBar title={t('adminTitle')} />
      <Page>
        {info === undefined ? (
          <Empty>{t('loading')}</Empty>
        ) : info === null ? (
          <Card className="space-y-2" data-testid="approve-invalid">
            <p className="font-semibold">{t('approveLinkInvalid')}</p>
            <p className="text-sm text-muted">{t('approveLinkInvalidHint')}</p>
          </Card>
        ) : (
          <div className="space-y-4">
            <Card className="text-[15px]">
              <p className="mb-2 text-lg font-bold">{info.name}</p>
              {row(t('ownerName'), info.owner_name)}
              {row(t('approveAddress'), [info.street, [info.zip, info.city].filter(Boolean).join(' ')].filter(Boolean).join(', '))}
              {row(t('adminLogin'), info.login)}
              {row(t('phone'), info.phone)}
              {row(t('taxNumber'), info.tax_number)}
              {row(t('vatId'), info.vat_id)}
              {row(t('concession'), info.concession_number)}
              {row(t('adminRegistered'), fmtDate(info.created_at))}
            </Card>
            <ErrorText>{error}</ErrorText>
            {done === 'approved' || (!done && info.approved) ? (
              <Card className="text-center font-semibold text-ok" data-testid="approve-done">✓ {t('approveDone')}</Card>
            ) : done === 'rejected' ? (
              <Card className="text-center font-semibold" data-testid="approve-rejected">{t('approveRejected')}</Card>
            ) : info.used ? (
              <Card className="text-center text-sm text-muted">{t('approveLinkUsed')}</Card>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Button variant="secondary" disabled={busy} onClick={() => decide(false)}>
                  {t('adminReject')}
                </Button>
                <Button disabled={busy} onClick={() => decide(true)} data-testid="approve-link">
                  ✓ {t('adminApprove')}
                </Button>
              </div>
            )}
          </div>
        )}
      </Page>
      {dialog}
    </>
  )
}
