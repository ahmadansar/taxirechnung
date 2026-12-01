import { useState, type FormEvent } from 'react'
import { Button, Card, ErrorText, Field, Input, Page, TopBar } from '../components/ui'
import { useI18n } from '../lib/i18n'
import { store } from '../lib/store'

/** Opened from the "reset password" email: choose a new password. */
export default function ResetPasswordPage({ onDone }: { onDone: () => void }) {
  const { t, te } = useI18n()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (pw.length < 8) return setError(t('passwordMin'))
    if (pw !== pw2) return setError(t('passwordMismatch'))
    setBusy(true)
    try {
      // the session from the email link is stored asynchronously – wait for it briefly
      for (let i = 0; i < 20 && !(await store.getUser()); i++) await new Promise((r) => setTimeout(r, 250))
      if (!(await store.getUser())) throw new Error(t('resetLinkInvalid'))
      await store.updatePassword!(pw)
      setDone(true)
    } catch (err) {
      setError(/session|expired|invalid/i.test(String(err)) ? t('resetLinkInvalid') : te(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <TopBar title={t('newPasswordTitle')} />
      <Page>
        {done ? (
          <Card className="space-y-4 text-center">
            <p className="text-lg font-bold text-ok">✓ {t('passwordChanged')}</p>
            <Button block onClick={onDone}>
              {t('continue')}
            </Button>
          </Card>
        ) : (
          <form onSubmit={submit}>
            <Card className="space-y-4">
              <p className="text-sm text-muted">{t('newPasswordHint')}</p>
              <Field label={t('newPassword')} hint={t('passwordMin')}>
                <Input id="new-password" type="password" autoComplete="new-password" minLength={8} required value={pw} onChange={(e) => setPw(e.target.value)} />
              </Field>
              <Field label={t('repeatPassword')}>
                <Input id="new-password-2" type="password" autoComplete="new-password" minLength={8} required value={pw2} onChange={(e) => setPw2(e.target.value)} />
              </Field>
              <ErrorText>{error}</ErrorText>
              <Button type="submit" block disabled={busy}>
                {t('savePassword')}
              </Button>
            </Card>
          </form>
        )}
      </Page>
    </>
  )
}
