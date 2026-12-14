import { useState } from 'react'
import { Link } from 'react-router-dom'
import { downloadFullBackup } from '../lib/backup'
import { useI18n } from '../lib/i18n'
import { useSession } from '../lib/session'
import { store } from '../lib/store'
import { Button, Card, ErrorText, Input } from './ui'

const WORD = 'LÖSCHEN'

/** "Konto löschen" (Google Play + DSGVO Art. 17). Owner: whole company; driver: only the login. */
export function DeleteAccount() {
  const { t, te } = useI18n()
  const { company, refresh } = useSession()
  const [open, setOpen] = useState(false)
  const [word, setWord] = useState('')
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  const owner = !!company && company.role !== 'driver'
  // only a working (approved) company can have invoices that must be kept
  const hasData = owner && company?.approved_at !== null
  const ready = word.trim().toUpperCase() === WORD && (!hasData || saved)

  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="w-full py-2 text-center text-sm text-danger underline" data-testid="delete-account-open">
        {t('delTitle')}
      </button>
    )

  async function backup() {
    setBusy('…')
    try {
      await downloadFullBackup((d, n) => setBusy(`${d}/${n}`))
      setSaved(true)
    } catch (e) {
      setError(te(e))
    } finally {
      setBusy('')
    }
  }

  async function remove() {
    setBusy(t('delBusy'))
    setError('')
    try {
      await store.deleteAccount()
      window.location.hash = '#/'
      await refresh()
    } catch (e) {
      setError(te(e))
      setBusy('')
    }
  }

  return (
    <Card className="space-y-3 border-danger/40" data-testid="delete-account">
      <p className="font-bold text-danger">{t('delTitle')}</p>
      <p className="text-sm">{owner ? t('delOwnerText') : company ? t('delDriverText') : t('delNoCompanyText')}</p>
      {hasData && (
        <>
          <p className="text-sm text-muted">{t('delBackupHint')}</p>
          <Button type="button" variant="secondary" block onClick={backup} disabled={!!busy}>
            {busy && busy !== t('delBusy') ? `${t('loading')} ${busy}` : t('backupNow')}
          </Button>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1 h-4 w-4" checked={saved} onChange={(e) => setSaved(e.target.checked)} data-testid="delete-saved" />
            <span>{t('delSavedCheck')}</span>
          </label>
        </>
      )}
      <label className="block text-sm">
        {t('delTypeWord').replace('{word}', WORD)}
        <Input value={word} onChange={(e) => setWord(e.target.value)} autoCapitalize="characters" autoComplete="off" className="mt-1" data-testid="delete-word" />
      </label>
      <ErrorText>{error}</ErrorText>
      <Button type="button" variant="danger" block disabled={!ready || !!busy} onClick={remove} data-testid="delete-confirm">
        {busy === t('delBusy') ? busy : t('delConfirm')}
      </Button>
      <Button type="button" variant="ghost" block onClick={() => setOpen(false)} disabled={!!busy}>
        {t('cancel')}
      </Button>
      <p className="text-center text-xs text-muted">
        <Link to="/legal/konto-loeschen" className="underline">
          {t('delMoreInfo')}
        </Link>
      </p>
    </Card>
  )
}
