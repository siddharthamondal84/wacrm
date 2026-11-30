import type { MetaPhoneInfo } from './meta-api'

/** Meta's current state and our historical /register record are independent evidence. */
export function phoneRegistrationStatus(info: MetaPhoneInfo, registeredAt: string | null) {
  const cloudApiConnected = info.platform_type === 'CLOUD_API' && info.status === 'CONNECTED'
  const coexistenceVerified = cloudApiConnected && info.is_on_biz_app === true
  const connectedSandbox = info.account_mode === 'SANDBOX' && info.status === 'CONNECTED'
  return {
    cloudApiConnected,
    coexistenceVerified,
    connectedSandbox,
    locallyMarkedRegistered: registeredAt != null,
  }
}
