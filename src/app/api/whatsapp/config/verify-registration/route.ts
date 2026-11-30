import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { decrypt } from '@/lib/whatsapp/encryption'
import {
  getSubscribedApps,
  verifyPhoneNumber,
} from '@/lib/whatsapp/meta-api'
import { checkRateLimit, rateLimitResponse, RATE_LIMITS } from '@/lib/rate-limit'
import { getT } from '@/lib/i18n/translate'
import { phoneRegistrationStatus } from '@/lib/whatsapp/registration-status'

const t = getT('Api')

/**
 * GET /api/whatsapp/config/verify-registration
 *
 * Diagnostic endpoint for Meta phone state and local setup history.
 *
 * Three checks run independently so the UI can show which step
 * passes and which fails:
 *
 *   1. phone_info  — GET /{phone_number_id} succeeds
 *   2. waba_subscription — our app appears in
 *                    GET /{waba_id}/subscribed_apps
 *   3. registered_at — local timestamp set when /register succeeded.
 *      Its absence says nothing conclusive about a number already
 *      connected on Meta, including Business app coexistence.
 *
 * Returns 200 in every non-auth case. `live` means Meta reports a
 * connected Cloud API number and a WABA subscription; webhook delivery
 * remains unverified until a real callback event is observed.
 */
export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) {
    return NextResponse.json({ error: t('common.unauthorized') }, { status: 401 })
  }

  const limit = checkRateLimit(`whatsapp-admin:${user.id}`, RATE_LIMITS.whatsappAdmin)
  if (!limit.success) return rateLimitResponse(limit)

  // whatsapp_config is one-row-per-account post-017. Resolve the
  // caller's account_id so a teammate who joined an existing account
  // sees the same registration state as the admin who set it up.
  const { data: profile } = await supabase
    .from('profiles')
    .select('account_id')
    .eq('user_id', user.id)
    .maybeSingle()
  const accountId = profile?.account_id as string | undefined
  if (!accountId) {
    return NextResponse.json({
      live: false,
      checks: { config_exists: false },
      message: t('common.profileNotLinked'),
    })
  }

  const { data: config } = await supabase
    .from('whatsapp_config')
    .select('*')
    .eq('account_id', accountId)
    .maybeSingle()

  if (!config) {
    return NextResponse.json({
      live: false,
      checks: { config_exists: false },
      message: t('whatsappConfig.noConfigShort'),
    })
  }

  let accessToken: string
  try {
    accessToken = decrypt(config.access_token)
  } catch {
    return NextResponse.json({
      live: false,
      checks: {
        config_exists: true,
        token_decryptable: false,
      },
      message:
        t('whatsappConfig.tokenUndecryptable'),
    })
  }

  const checks: {
    config_exists: boolean
    token_decryptable: boolean
    phone_metadata_ok: boolean
    waba_subscribed_to_app: boolean | null
    locally_marked_registered: boolean
    cloud_api_connected: boolean | null
    coexistence_verified: boolean | null
    webhook_reachable: boolean | null
  } = {
    config_exists: true,
    token_decryptable: true,
    phone_metadata_ok: false,
    waba_subscribed_to_app: null,
    locally_marked_registered: config.registered_at != null,
    cloud_api_connected: null,
    coexistence_verified: null,
    webhook_reachable: null,
  }
  const errors: string[] = []

  // 1. Phone metadata, including Meta's own sandbox and connection state.
  let connectedSandbox = false
  try {
    const phoneInfo = await verifyPhoneNumber({
      phoneNumberId: config.phone_number_id,
      accessToken,
    })
    checks.phone_metadata_ok = true
    const state = phoneRegistrationStatus(phoneInfo, config.registered_at)
    checks.cloud_api_connected = state.cloudApiConnected
    checks.coexistence_verified = typeof phoneInfo.is_on_biz_app === 'boolean'
      ? state.coexistenceVerified
      : null
    connectedSandbox = state.connectedSandbox
  } catch (err) {
    errors.push(
      t('whatsappConfig.phoneCheckFailed', { message: err instanceof Error ? err.message : String(err) }),
    )
  }

  // 2. WABA subscription — only meaningful if we have a waba_id
  if (config.waba_id) {
    try {
      const subs = await getSubscribedApps({
        wabaId: config.waba_id,
        accessToken,
      })
      // Meta returns the apps subscribed to this WABA. If the list
      // is non-empty, OUR app is in there (the access_token we used
      // belongs to our app — Meta wouldn't return data for an app
      // the token can't see). Treat any entry as success.
      checks.waba_subscribed_to_app = subs.length > 0
      if (!checks.waba_subscribed_to_app) {
        errors.push(
          t('whatsappConfig.wabaNoApps'),
        )
      }
    } catch (err) {
      errors.push(
        t('whatsappConfig.wabaCheckFailed', { message: err instanceof Error ? err.message : String(err) }),
      )
    }
  } else {
    errors.push(
      t('whatsappConfig.noWabaId'),
    )
  }

  // No server-side Meta delivery probe exists here. A configured ngrok
  // callback is not proof that Meta can reach it, so keep this unknown.
  // Compatibility field: Meta connection + subscription, not proof of
  // callback delivery. The separate reachability state remains unverified.
  const live = checks.cloud_api_connected === true && checks.waba_subscribed_to_app === true

  return NextResponse.json({
    live,
    checks,
    connected_sandbox: connectedSandbox,
    token_valid: checks.phone_metadata_ok,
    phone_metadata: checks.phone_metadata_ok ? 'verified' : 'unavailable',
    cloud_api_connection: checks.cloud_api_connected === null ? 'unknown' : checks.cloud_api_connected ? 'connected' : 'not_connected',
    coexistence: checks.coexistence_verified === null ? 'unknown' : checks.coexistence_verified ? 'verified' : 'not_verified',
    webhook_reachability: 'unverified',
    local_registration: checks.locally_marked_registered ? 'recorded' : 'not_recorded',
    errors,
    last_registration_error: config.last_registration_error ?? null,
    registered_at: config.registered_at ?? null,
    subscribed_apps_at: config.subscribed_apps_at ?? null,
  })
}
