// Guest mode ("App ansehen ohne Konto"): new visitors look around in the full app with example data that lives
// only on this device (the local store). Reading, opening PDFs and browsing works; everything that would save
// (new invoice, customer, paid, storno, settings, bank …) opens the "Konto anlegen" prompt instead.
// Nothing of the guest session reaches the server or a real login.
import type { Store } from './store/types'

const FLAG = 'taxirechnung:guest'
export const GUEST_EVENT = 'taxirechnung:guest-signup'
export const GUEST_ERROR = 'guestSignup'

function ls(k: string): string | null {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
function lsSet(k: string, v: string) {
  try {
    localStorage.setItem(k, v)
  } catch {
    /* private mode */
  }
}
/** customer pay links, approval links, legal pages and auth e-mail links always need the real server */
function realOnlyUrl() {
  if (typeof location === 'undefined') return false
  const all = location.search + location.hash
  return /[?&]pay=/.test(location.search) || /^#\/(freischalten|legal)/.test(location.hash) ||
    /access_token=|refresh_token=|type=recovery|error_description=/.test(all)
}
function hasStoredLogin() {
  try {
    for (let i = 0; i < localStorage.length; i++) if (/^sb-.*-auth-token$/.test(localStorage.key(i) ?? '')) return true
  } catch {
    /* private mode */
  }
  return false
}

/** decided once at start: brand-new visitors (never logged in, never chose) begin in guest mode */
export const guest: boolean = (() => {
  if (realOnlyUrl()) return false
  const f = ls(FLAG)
  if (f === null) return !hasStoredLogin()
  return f === '1'
})()

function restart(hash: string) {
  location.hash = hash
  location.reload()
}
export function enterGuest() {
  lsSet(FLAG, '1')
  restart('#/')
}
export function leaveGuest(to: 'register' | 'login') {
  lsSet(FLAG, '0')
  restart(to === 'register' ? '#/register' : '#/')
}
export function askSignup() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(GUEST_EVENT))
}
export class GuestError extends Error {
  constructor() {
    super(GUEST_ERROR)
  }
}

/** methods that change data → refused in guest mode */
const WRITES = [
  'signUp', 'signIn', 'resetPassword', 'updatePassword', 'deleteAccount', 'saveCompany', 'saveCustomer', 'deleteCustomer',
  'createInvoice', 'setPaid', 'cancelInvoice', 'markReminded', 'createInvite', 'removeMember', 'acceptInvite',
  'connectBank', 'runBankSync', 'disconnectBank', 'archiveInvoice',
] as const

/**
 * The local store, filled once with the example data, behind a guard: reads pass through, writes ask to sign up.
 * `seed` writes through the unguarded store.
 */
export function guestStore(base: Store, seed: (s: Store) => Promise<void>): Store {
  let ready: Promise<void> | null = null
  const prepare = () =>
    (ready ??= (async () => {
      if (!(await base.getUser())) await seed(base)
    })())
  const refuse = async () => {
    askSignup()
    throw new GuestError()
  }
  const wrapped: Store = {
    ...base,
    getUser: async () => (await prepare(), base.getUser()),
    signOut: async () => leaveGuest('login'),
    markBackup: async () => {},
    onAuthEvent: undefined,
  }
  for (const m of WRITES) if (m in base) (wrapped as unknown as Record<string, unknown>)[m] = refuse
  return wrapped
}
