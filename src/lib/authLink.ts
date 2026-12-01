// Links from Supabase emails (password reset, email confirmation) come back as …/#access_token=…&type=recovery
// or …/#error=…&error_description=…  index.html saves the hash before the router or Supabase touch it.
const raw: string = (window as unknown as { __authHash?: string }).__authHash ?? ''
const params = new URLSearchParams(raw.replace(/^#\/?/, ''))

export const recoveryLink = params.get('type') === 'recovery' && params.has('access_token')
export const authLinkError = params.get('error_code') || params.get('error_description') || params.get('error') || ''

/** remove an error hash so it doesn't stay in the address bar */
export function clearAuthErrorHash() {
  if (authLinkError) history.replaceState(history.state, '', location.pathname + location.search)
}
