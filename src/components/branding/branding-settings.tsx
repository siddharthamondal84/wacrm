'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { BrandMark, useBranding } from './branding-provider'
import { MAX_BRAND_NAME_LENGTH, MAX_LOGO_BYTES } from '@/lib/branding'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function BrandingSettings() {
  const { brand, update } = useBranding()
  const [name, setName] = useState(brand.name)
  const [file, setFile] = useState<File | null>(null)
  const [remove, setRemove] = useState(false)
  const [saving, setSaving] = useState(false)
  useEffect(() => { setName(brand.name) }, [brand.name])

  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (file && (file.size > MAX_LOGO_BYTES || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type))) {
      toast.error('Choose a PNG, JPEG, or WebP image up to 2 MB')
      return
    }
    setSaving(true)
    try {
      const form = new FormData()
      form.set('name', name)
      if (file) form.set('logo', file)
      if (remove) form.set('removeLogo', 'true')
      const response = await fetch('/api/branding', { method: 'PATCH', body: form })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not save branding')
      update(result)
      setFile(null)
      setRemove(false)
      toast.success('Branding saved')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save branding')
    } finally { setSaving(false) }
  }

  return <div className="mt-10 border-t border-border pt-8">
    <h3 className="text-sm font-semibold text-foreground">Application name and logo</h3>
    <p className="mt-1 text-sm text-muted-foreground">Shown in the sidebar, login, and signup screens.</p>
    <div className="mt-4 flex items-center gap-3"><BrandMark className="h-12 w-12" iconClassName="h-6 w-6" /><span className="font-medium">{brand.name}</span></div>
    {brand.canEdit ? <form onSubmit={save} className="mt-5 space-y-4">
      <div className="space-y-2"><Label htmlFor="brand-name">Application name</Label><Input id="brand-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={MAX_BRAND_NAME_LENGTH} required /></div>
      <div className="space-y-2"><Label htmlFor="brand-logo">Logo (PNG, JPEG, or WebP; max 2 MB)</Label><Input id="brand-logo" type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => { setFile(event.target.files?.[0] ?? null); setRemove(false) }} /></div>
      {brand.logoUrl && <Button type="button" variant="outline" onClick={() => { setFile(null); setRemove(true) }}>Remove current logo</Button>}
      {remove && <p className="text-sm text-muted-foreground">The current logo will be removed when you save.</p>}
      <div><Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save branding'}</Button></div>
    </form> : <p className="mt-4 text-sm text-muted-foreground">Only the installation owner can edit this branding.</p>}
  </div>
}
