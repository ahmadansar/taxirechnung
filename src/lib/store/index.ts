import { guest, guestStore } from '../guest'
import { seedDemo } from '../seed'
import { localStore } from './local'
import { createSupabaseStore } from './supabase'
import type { Store } from './types'

declare const __DEMO_BUILD__: boolean

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** Cloud mode when Supabase keys are configured, otherwise demo mode (browser storage). */
export const store: Store = __DEMO_BUILD__ || !url || !key
  ? localStore
  : guest
  ? guestStore(localStore, seedDemo) // look around with example data, sign up to save (lib/guest.ts)
  : createSupabaseStore(url, key)

export type { Store } from './types'
