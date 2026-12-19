// Guest mode UI: the "Konto anlegen" sheet, shown only when a guest tries to save something (lib/guest.ts sends the event).
import { useEffect, useState } from 'react'
import { guest, GUEST_EVENT, leaveGuest } from '../lib/guest'
import { useI18n } from '../lib/i18n'
import { Button } from './ui'

export function GuestSheet() {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!guest) return
    const on = () => setOpen(true)
    window.addEventListener(GUEST_EVENT, on)
    return () => window.removeEventListener(GUEST_EVENT, on)
  }, [])
  if (!guest || !open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center" onClick={() => setOpen(false)}>
      <div role="dialog" aria-modal="true" aria-labelledby="guest-title" data-testid="guest-sheet"
        className="pb-safe w-full max-w-md space-y-4 rounded-3xl bg-card p-6" onClick={(e) => e.stopPropagation()}>
        <h2 id="guest-title" className="text-[22px] font-bold">{t('guestTitle')}</h2>
        <p className="text-[15px] leading-relaxed text-muted">{t('guestText')}</p>
        <Button block onClick={() => leaveGuest('register')} data-testid="guest-register">{t('guestRegister')}</Button>
        <Button block variant="secondary" onClick={() => leaveGuest('login')}>{t('guestHaveAccount')}</Button>
        <p className="text-sm text-muted">{t('guestDriverHint')}</p>
        <Button block variant="ghost" onClick={() => setOpen(false)}>{t('guestKeepLooking')}</Button>
      </div>
    </div>
  )
}
