export const MAX_BRAND_NAME_LENGTH = 80
export const MAX_LOGO_BYTES = 2 * 1024 * 1024
export const BRAND_BUCKET = 'site-branding'

export function validBrandName(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= MAX_BRAND_NAME_LENGTH
}

export function validLogo(bytes: Uint8Array, mime: string): boolean {
  if (bytes.length === 0 || bytes.length > MAX_LOGO_BYTES) return false
  if (mime === 'image/png') {
    return bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((n, i) => bytes[i] === n)
  }
  if (mime === 'image/jpeg') return bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
  if (mime === 'image/webp') {
    return bytes.length >= 12 &&
      String.fromCharCode(...bytes.subarray(0, 4)) === 'RIFF' &&
      String.fromCharCode(...bytes.subarray(8, 12)) === 'WEBP'
  }
  return false
}

export function brandLogoUrl(logoPath: string | null, updatedAt: string): string | null {
  return logoPath ? `/api/branding/logo?v=${encodeURIComponent(updatedAt)}` : null
}
