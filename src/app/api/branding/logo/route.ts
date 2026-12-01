import { createClient } from '@supabase/supabase-js'
import { BRAND_BUCKET } from '@/lib/branding'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data: brand, error } = await client.from('site_branding').select('logo_path').eq('id', true).maybeSingle()
    if (error || !brand?.logo_path) return new Response(null, { status: 404 })
    const { data, error: downloadError } = await client.storage.from(BRAND_BUCKET).download(brand.logo_path)
    if (downloadError || !data) return new Response(null, { status: 404 })
    const type = brand.logo_path.endsWith('.png') ? 'image/png' : brand.logo_path.endsWith('.jpg') ? 'image/jpeg' : brand.logo_path.endsWith('.webp') ? 'image/webp' : null
    if (!type) return new Response(null, { status: 404 })
    return new Response(await data.arrayBuffer(), { headers: { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=300' } })
  } catch {
    return new Response(null, { status: 503 })
  }
}
