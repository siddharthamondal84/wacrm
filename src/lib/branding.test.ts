import { describe, expect, it } from 'vitest'
import { brandLogoUrl, MAX_LOGO_BYTES, validBrandName, validLogo } from './branding'

describe('site branding validation', () => {
  it('requires a nonblank name within the database limit', () => {
    expect(validBrandName(' New brand ')).toBe(true)
    expect(validBrandName('   ')).toBe(false)
    expect(validBrandName('x'.repeat(81))).toBe(false)
  })
  it('checks actual image signatures, MIME type and size', () => {
    expect(validLogo(new Uint8Array([137,80,78,71,13,10,26,10]), 'image/png')).toBe(true)
    expect(validLogo(new Uint8Array([255,216,255,0]), 'image/jpeg')).toBe(true)
    expect(validLogo(new TextEncoder().encode('RIFFxxxxWEBP'), 'image/webp')).toBe(true)
    expect(validLogo(new TextEncoder().encode('<script>'), 'image/png')).toBe(false)
    expect(validLogo(new Uint8Array(MAX_LOGO_BYTES + 1), 'image/jpeg')).toBe(false)
    expect(validLogo(new Uint8Array([255,216,255]), 'image/svg+xml')).toBe(false)
  })
  it('returns an internal URL and cache busts changed logos', () => {
    expect(brandLogoUrl(null, 'a')).toBe(null)
    expect(brandLogoUrl('logo/test.png', '2026-12-01T00:00:00Z')).toBe('/api/branding/logo?v=2026-12-01T00%3A00%3A00Z')
  })
})
