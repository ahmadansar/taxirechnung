import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { isNative } from './native'

declare const __DEMO_BUILD__: boolean

// Store apps: files are written to the app's cache folder and handed to the system share sheet
// (Mail, WhatsApp, Drive, "Save to Files" …) – a WebView cannot download or share Blobs itself.
function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '')
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}
async function nativeShare(files: { blob: Blob; name: string }[], title: string, text?: string): Promise<'shared' | 'cancelled'> {
  const uris: string[] = []
  for (const f of files) {
    const res = await Filesystem.writeFile({ path: f.name, data: await blobToBase64(f.blob), directory: Directory.Cache })
    uris.push(res.uri)
  }
  try {
    await Share.share({ files: uris, title, text, dialogTitle: title })
    return 'shared'
  } catch (e) {
    if (/cancel/i.test(String((e as Error)?.message ?? e))) return 'cancelled'
    throw e
  }
}

// When the demo runs as a hosted claude.ai artifact, plain downloads are blocked by the
// sandbox; the artifact's `downloads` capability offers the file to the viewer instead.
type Downloads = { save(r: { filename: string; data: Blob }): Promise<unknown> }
const w = window as unknown as { claude?: { use?: (n: string) => Promise<unknown> } }
const artifactDownloads: Promise<Downloads | null> =
  __DEMO_BUILD__ && w.claude?.use ? (w.claude.use('downloads') as Promise<Downloads | null>).catch(() => null) : Promise.resolve(null)
export const inArtifact = () => __DEMO_BUILD__ && !!w.claude?.use

function browserDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export async function downloadBlob(blob: Blob, filename: string) {
  if (isNative) {
    await nativeShare([{ blob, name: filename }], filename)
    return
  }
  const dl = await artifactDownloads
  if (dl) {
    try {
      await dl.save({ filename, data: blob })
    } catch {
      /* viewer declined or saving unavailable */
    }
    return
  }
  browserDownload(blob, filename)
}

/** Opens the phone's share sheet (Mail, WhatsApp, …) with the PDF attached.
 *  Falls back to a download where file sharing isn't supported. */
export async function shareFile(blob: Blob, filename: string, title: string, text: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  if (isNative) return nativeShare([{ blob, name: filename }], title, text)
  const file = new File([blob], filename, { type: blob.type || 'application/pdf' })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (!inArtifact() && nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title, text })
      return 'shared'
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return 'cancelled'
    }
  }
  await downloadBlob(blob, filename)
  return 'downloaded'
}

/** Share a text message (WhatsApp, SMS, Mail …); falls back to copying it. */
export async function shareText(text: string): Promise<'shared' | 'copied' | 'cancelled'> {
  if (isNative) {
    try {
      await Share.share({ text })
      return 'shared'
    } catch {
      return 'cancelled'
    }
  }
  if (!inArtifact() && navigator.share) {
    try {
      await navigator.share({ text })
      return 'shared'
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return 'cancelled'
    }
  }
  await navigator.clipboard?.writeText(text).catch(() => {})
  return 'copied'
}

/** Share several files at once (e.g. reminder + original invoice); downloads them where sharing isn't possible. */
export async function shareFiles(files: { blob: Blob; name: string }[], title: string, text: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  if (isNative) return nativeShare(files, title, text)
  const list = files.map((f) => new File([f.blob], f.name, { type: f.blob.type || 'application/pdf' }))
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (!inArtifact() && nav.share && nav.canShare?.({ files: list })) {
    try {
      await nav.share({ files: list, title, text })
      return 'shared'
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return 'cancelled'
    }
  }
  for (const f of files) await downloadBlob(f.blob, f.name)
  return 'downloaded'
}
