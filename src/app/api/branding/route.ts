import { createClient as createAdminClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireRole, toErrorResponse } from '@/lib/auth/account'
import { BRAND_BUCKET, MAX_LOGO_BYTES, brandLogoUrl, validBrandName, validLogo } from '@/lib/branding'

export const dynamic = 'force-dynamic'

function admin() {
  return createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

async function ownerAccount(client: ReturnType<typeof admin>) {
  const { data, error } = await client.from('accounts').select('id, owner_user_id').order('created_at', { ascending: true }).order('id', { ascending: true }).limit(1).maybeSingle()
  if (error) throw error
  return data
}

export async function GET() {
  try {
    const client = admin()
    const { data: brand, error } = await client.from('site_branding').select('owner_account_id, name, logo_path, updated_at').eq('id', true).maybeSingle()
    if (error) throw error
    const owner = await ownerAccount(client)
    const session = await createClient()
    const { data: { user } } = await session.auth.getUser()
    return NextResponse.json({
      name: brand?.name ?? 'conversaflow crm',
      logoUrl: brand?.logo_path ? brandLogoUrl(brand.logo_path, brand.updated_at) : '/conversaflow-logo.png',
      canEdit: !!user && !!owner && user.id === owner.owner_user_id && (!brand || brand.owner_account_id === owner.id),
    }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return NextResponse.json({ error: 'Branding is unavailable' }, { status: 503 })
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireRole('owner')
    const client = admin()
    const owner = await ownerAccount(client)
    if (!owner || owner.id !== ctx.accountId || owner.owner_user_id !== ctx.userId) {
      return NextResponse.json({ error: 'Only the installation owner can edit branding' }, { status: 403 })
    }
    const { data: old, error: oldError } = await client.from('site_branding').select('owner_account_id, logo_path').eq('id', true).maybeSingle()
    if (oldError) throw oldError
    if (old && old.owner_account_id !== ctx.accountId) {
      return NextResponse.json({ error: 'Branding belongs to another account' }, { status: 403 })
    }
    const form = await request.formData()
    const name = form.get('name')
    if (!validBrandName(name)) return NextResponse.json({ error: 'Enter a name of 1 to 80 characters' }, { status: 400 })
    const file = form.get('logo')
    const remove = form.get('removeLogo') === 'true'
    if (file && (!(file instanceof File) || remove || file.size > MAX_LOGO_BYTES)) {
      return NextResponse.json({ error: 'Invalid logo upload' }, { status: 400 })
    }
    let logoPath: string | null = remove ? null : old?.logo_path ?? null
    if (file instanceof File) {
      const bytes = new Uint8Array(await file.arrayBuffer())
      if (!validLogo(bytes, file.type)) return NextResponse.json({ error: 'Upload a PNG, JPEG, or WebP image up to 2 MB' }, { status: 400 })
      const extension = file.type === 'image/png' ? 'png' : file.type === 'image/jpeg' ? 'jpg' : 'webp'
      logoPath = `logo/${crypto.randomUUID()}.${extension}`
      const { error } = await client.storage.from(BRAND_BUCKET).upload(logoPath, bytes, { contentType: file.type, upsert: false })
      if (error) throw error
    }
    const updatedAt = new Date().toISOString()
    const { error } = await client.from('site_branding').upsert({ id: true, owner_account_id: ctx.accountId, name: name.trim(), logo_path: logoPath, updated_at: updatedAt })
    if (error) {
      if (file instanceof File && logoPath) await client.storage.from(BRAND_BUCKET).remove([logoPath])
      throw error
    }
    if (old?.logo_path && old.logo_path !== logoPath) await client.storage.from(BRAND_BUCKET).remove([old.logo_path])
    return NextResponse.json({ name: name.trim(), logoUrl: brandLogoUrl(logoPath, updatedAt) ?? '/conversaflow-logo.png', canEdit: true })
  } catch (error) {
    return toErrorResponse(error)
  }
}
