import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HEARTBEAT_MS } from './presence'
import { isTransientPresenceError, PresenceHeartbeatScheduler, presenceRetryDelay } from './presence-heartbeat-scheduler'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('PresenceHeartbeatScheduler', () => {
  it('coalesces focus bursts and never overlaps an in-flight RPC', async () => {
    let finish!: (value: { error: null }) => void
    const send = vi.fn(() => new Promise<{ error: null }>((resolve) => { finish = resolve }))
    const scheduler = new PresenceHeartbeatScheduler(send, vi.fn(), vi.fn())
    scheduler.start()
    scheduler.trigger()
    scheduler.trigger()
    expect(send).toHaveBeenCalledTimes(1)
    finish({ error: null })
    await vi.advanceTimersByTimeAsync(0)
    scheduler.trigger()
    expect(send).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS)
    expect(send).toHaveBeenCalledTimes(2)
    scheduler.stop()
  })

  it('backs off transient fetch failures and retries after recovery', async () => {
    const send = vi.fn()
      .mockResolvedValueOnce({ error: { message: 'TypeError: Failed to fetch' } })
      .mockResolvedValueOnce({ error: null })
    const onFailure = vi.fn()
    const onRecovery = vi.fn()
    const scheduler = new PresenceHeartbeatScheduler(send, onFailure, onRecovery)
    scheduler.start()
    await vi.advanceTimersByTimeAsync(0)
    scheduler.trigger()
    expect(send).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(4_999)
    expect(send).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(send).toHaveBeenCalledTimes(2)
    expect(onFailure).toHaveBeenCalledWith(expect.anything(), true, true)
    expect(onRecovery).toHaveBeenCalledTimes(1)
    scheduler.stop()
  })

  it('retries immediately when the network comes back and stops on unmount', async () => {
    const send = vi.fn().mockResolvedValueOnce({ error: new TypeError('Failed to fetch') }).mockResolvedValue({ error: null })
    const scheduler = new PresenceHeartbeatScheduler(send, vi.fn(), vi.fn())
    scheduler.start()
    await vi.advanceTimersByTimeAsync(0)
    scheduler.trigger(true)
    await vi.advanceTimersByTimeAsync(0)
    expect(send).toHaveBeenCalledTimes(2)
    scheduler.stop()
    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS * 2)
    expect(send).toHaveBeenCalledTimes(2)
  })

  it('keeps auth and RPC failures on the normal heartbeat cadence', async () => {
    const error = { message: 'Unauthorized', code: '42501' }
    const send = vi.fn().mockResolvedValue({ error })
    const onFailure = vi.fn()
    const scheduler = new PresenceHeartbeatScheduler(send, onFailure, vi.fn())
    scheduler.start()
    await vi.advanceTimersByTimeAsync(0)
    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS - 1)
    expect(send).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(send).toHaveBeenCalledTimes(2)
    expect(onFailure).toHaveBeenNthCalledWith(1, error, false, true)
    expect(onFailure).toHaveBeenNthCalledWith(2, error, false, false)
    scheduler.stop()
  })
})

it('separates transport failures from authentication and RPC errors', () => {
  expect(isTransientPresenceError({ message: 'TypeError: Failed to fetch' })).toBe(true)
  expect(isTransientPresenceError({ message: 'Unauthorized', code: '42501' })).toBe(false)
  expect(isTransientPresenceError({ message: 'Could not find the function', code: 'PGRST202' })).toBe(false)
  expect([1, 2, 3, 4, 5].map(presenceRetryDelay)).toEqual([5_000, 10_000, 20_000, HEARTBEAT_MS, HEARTBEAT_MS])
})
