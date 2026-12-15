// Store apps (Android / iPhone) are built with Capacitor from the same code ("npm run build:native").
// Inside them the page runs from https://localhost (Android) or capacitor://localhost (iOS),
// so links that customers or e-mails open must point to the public website instead.
import { Capacitor } from '@capacitor/core'

export const isNative = Capacitor.isNativePlatform()

/** Public address of the web app (pay links, e-mail links, invite links). */
export const PUBLIC_URL = 'https://meinerechnungs.de/'

/** Base URL for links that leave the device: the website in the store apps, else this page. */
export const appBaseUrl = () => (isNative ? PUBLIC_URL : window.location.origin + window.location.pathname)
