import { Linking, Platform, Share } from 'react-native';

// Platform plumbing for sharing a highlight. The pure parts (caption, tagged link, WhatsApp / X addresses) are in caption.ts.

/** The public address of the website, for the link inside shared posts. Browser: where the app is running. Phone: the
 *  optional EXPO_PUBLIC_SITE_URL environment variable (same value as SITE_URL for the website build). */
export function siteBase(): string | null {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && /^https?:/i.test(window.location?.origin ?? '')) {
    return window.location.origin;
  }
  const env = (process.env.EXPO_PUBLIC_SITE_URL ?? '').trim().replace(/\/+$/, '');
  return /^https?:\/\//i.test(env) ? env : null;
}

// ---- browser ----------------------------------------------------------------------------------------------------------

function pngFile(blob: Blob, name: string): File {
  return new File([blob], name, { type: 'image/png' });
}

/** Can this browser hand a picture file to the system share sheet (phones, Windows, macOS Safari / Chrome)? */
export function canShareFileWeb(blob: Blob | null, name: string): boolean {
  if (!blob || typeof navigator === 'undefined' || typeof navigator.canShare !== 'function' || typeof navigator.share !== 'function') return false;
  try {
    return navigator.canShare({ files: [pngFile(blob, name)] });
  } catch {
    return false;
  }
}

export async function shareBlobWeb(blob: Blob, name: string, text: string): Promise<'shared' | 'cancelled' | 'unsupported' | 'failed'> {
  if (!canShareFileWeb(blob, name)) return 'unsupported';
  try {
    await navigator.share({ files: [pngFile(blob, name)], text, title: 'Chessverse' });
    return 'shared';
  } catch (e) {
    return (e as { name?: string } | null)?.name === 'AbortError' ? 'cancelled' : 'failed';
  }
}

export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the old way */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

// ---- both -------------------------------------------------------------------------------------------------------------

/** Opens an address in the browser (new tab) or the phone's default handler (WhatsApp / X app when installed). */
export async function openExternal(url: string): Promise<boolean> {
  try {
    if (Platform.OS === 'web') {
      const w = window.open(url, '_blank', 'noopener,noreferrer');
      return !!w;
    }
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}

/** Phone fallback when the picture cannot be shared: the caption (with the link) through the normal share sheet. */
export async function shareTextNative(message: string): Promise<'shared' | 'cancelled' | 'failed'> {
  try {
    const r = await Share.share({ message });
    return r.action === Share.dismissedAction ? 'cancelled' : 'shared';
  } catch {
    return 'failed';
  }
}
