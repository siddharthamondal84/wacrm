import { describe, expect, it } from 'vitest'
import { phoneRegistrationStatus } from './registration-status'

describe('phoneRegistrationStatus', () => {
  const base = { id: 'phone', display_phone_number: '+44 20 1234 5678', platform_type: 'CLOUD_API', status: 'CONNECTED' }

  it('separates Meta connection from a missing local /register timestamp', () => {
    expect(phoneRegistrationStatus(base, null)).toMatchObject({ cloudApiConnected: true, coexistenceVerified: false, locallyMarkedRegistered: false })
  })

  it('requires a positive Business app field to verify coexistence', () => {
    expect(phoneRegistrationStatus({ ...base, is_on_biz_app: true }, null).coexistenceVerified).toBe(true)
    expect(phoneRegistrationStatus({ ...base, is_on_biz_app: false }, null).coexistenceVerified).toBe(false)
  })

  it('does not treat a disconnected number as connected coexistence', () => {
    expect(phoneRegistrationStatus({ ...base, status: 'DISCONNECTED', is_on_biz_app: true }, null).coexistenceVerified).toBe(false)
  })
})
