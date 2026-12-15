import { Link } from 'react-router-dom'
import { DeleteAccount } from '../components/DeleteAccount'
import { Button, Card, Page, TopBar } from '../components/ui'
import { OPERATOR } from '../legal/operator'
import { useI18n } from '../lib/i18n'
import { useSession } from '../lib/session'
import { store } from '../lib/store'
import { LegalLinks } from './Legal'

/** A new company waits until the operator approves it. */
export default function PendingPage() {
  const { t } = useI18n()
  const { company, user, refresh, isAdmin } = useSession()
  const subject = encodeURIComponent(`Freischaltung Taxi Rechnung: ${company?.name ?? ''}`)
  const body = encodeURIComponent(
    `Hallo,\n\nbitte schalten Sie unser Unternehmen frei:\n${company?.name}\n${company?.street}, ${company?.zip} ${company?.city}\nLogin: ${user?.email}\n\nVielen Dank`,
  )
  return (
    <>
      <TopBar title={t('pendingTitle')} />
      <Page>
        <Card className="space-y-4">
          <p className="text-4xl">⏳</p>
          <p className="text-[15px]">{t('pendingText')}</p>
          <div className="rounded-xl bg-soft p-3 text-sm">
            <b>{company?.name}</b>
            <br />
            {company?.street}, {company?.zip} {company?.city}
            <br />
            {user?.email}
          </div>
          <Button block onClick={() => refresh()}>
            {t('pendingCheck')}
          </Button>
          {(OPERATOR.approvalEmail || OPERATOR.email) && (
            <a href={`mailto:${OPERATOR.approvalEmail || OPERATOR.email}?subject=${subject}&body=${body}`} className="flex min-h-12 items-center justify-center rounded-xl border border-line text-[15px] font-semibold">
              ✉ {t('pendingContact')}
            </a>
          )}
          {isAdmin && (
            <Link to="/admin" className="block text-center text-sm underline">
              {t('adminTitle')}
            </Link>
          )}
          <Button
            variant="secondary"
            block
            onClick={async () => {
              await store.signOut()
              await refresh()
            }}
          >
            {t('logout')}
          </Button>
        </Card>
        <div className="mt-4">
          <DeleteAccount />
        </div>
        <LegalLinks className="mt-6" />
      </Page>
    </>
  )
}
