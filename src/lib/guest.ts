// Guest mode ("App ansehen ohne Konto"): new visitors look around in the full app with example data that lives
// only on this device (the local store). Reading, opening PDFs and browsing works; everything that would save
// (new invoice, customer, paid, storno, settings, bank …) opens the "Konto anlegen" prompt instead.
// Nothing of the guest session reaches the server or a real login.
import type { Store } from './store/types'

// set (for this app session) only when the person chose Anmelden / Konto anlegen in the prompt
const WANT_LOGIN = 'taxirechnung:wantLogin'
export const GUEST_EVENT = 'taxirechnung:guest-signup'
export const GUEST_ERROR = 'guestSignup'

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

function ss(k: string): string | null {
  try {
    return sessionStorage.getItem(k)
  } catch {
    return null
  }
}
function ssSet(k: string, v: string | null) {
  try {
    if (v === null) sessionStorage.removeItem(k)
    else sessionStorage.setItem(k, v)
  } catch {
    /* private mode */
  }
}
function wantsLogin() {
  return ss(WANT_LOGIN) === '1'
}

/** Like Uber: without a login the app always opens in guest mode. The login screen only shows after the person
 *  chose Anmelden / Konto anlegen in the prompt (or for e-mail, pay and legal links). Decided once at start. */
export const guest: boolean = !realOnlyUrl() && !wantsLogin() && !hasStoredLogin()

function restart(hash: string) {
  location.hash = hash
  location.reload()
}
export function enterGuest() {
  ssSet(WANT_LOGIN, null)
  // a stored login that no longer works (expired, deleted account) must not block guest mode
  try {
    for (const k of Object.keys(localStorage)) if (/^sb-.*-auth-token$/.test(k)) localStorage.removeItem(k)
  } catch {
    /* private mode */
  }
  restart('#/')
}
export function leaveGuest(to: 'register' | 'login') {
  ssSet(WANT_LOGIN, '1')
  restart(to === 'register' ? '#/register' : '#/')
}
/** Real mode but nobody logged in (logged out, expired login): back to guest mode unless the person asked for the
 *  login screen. Returns true when it switches (the page reloads). */
export function guestIfNoLogin(): boolean {
  // offline a valid login can look missing: never drop it then
  if (guest || wantsLogin() || realOnlyUrl() || (typeof navigator !== 'undefined' && !navigator.onLine)) return false
  enterGuest()
  return true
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
