import { HEARTBEAT_MS } from './presence'

export type PresenceRpcError = { message?: string; code?: string } | Error

/** Fetch failures have no HTTP response. PostgREST authorization/schema errors do. */
export function isTransientPresenceError(error: PresenceRpcError): boolean {
  if (error instanceof TypeError) return true
  if (error instanceof DOMException && error.name === 'AbortError') return true
  const message = error.message ?? ''
  return /(?:failed to fetch|networkerror|network request failed|load failed|aborterror)/i.test(message)
}

export function presenceRetryDelay(failures: number): number {
  return Math.min(HEARTBEAT_MS, 5_000 * 2 ** Math.min(Math.max(failures - 1, 0), 3))
}

/** One in-flight RPC and one timer per mounted tab. */
export class PresenceHeartbeatScheduler {
  private timer: ReturnType<typeof setTimeout> | null = null
  private inFlight = false
  private stopped = false
  private nextAttemptAt = 0
  private lastSuccessAt = 0
  private failures = 0

  constructor(
    private readonly send: () => Promise<{ error: PresenceRpcError | null }>,
    private readonly onFailure: (error: PresenceRpcError, transient: boolean, firstFailure: boolean) => void,
    private readonly onRecovery: () => void,
  ) {}

  start() {
    this.trigger()
  }

  /** `networkRestored` bypasses backoff after the browser's online event. */
  trigger(networkRestored = false) {
    if (this.stopped || this.inFlight) return
    if (networkRestored) this.nextAttemptAt = 0
    const now = Date.now()
    if (now < this.nextAttemptAt) {
      this.schedule(this.nextAttemptAt - now)
      return
    }
    if (now - this.lastSuccessAt < 1_000) return
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    void this.run()
  }

  stop() {
    this.stopped = true
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }

  private schedule(delay: number) {
    if (this.stopped) return
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      this.timer = null
      this.trigger()
    }, delay)
  }

  private async run() {
    this.inFlight = true
    try {
      const { error } = await this.send()
      if (error) throw error
      if (this.stopped) return
      if (this.failures > 0) this.onRecovery()
      this.failures = 0
      this.nextAttemptAt = 0
      this.lastSuccessAt = Date.now()
      this.schedule(HEARTBEAT_MS)
    } catch (error) {
      if (this.stopped) return
      const failure = error instanceof Error || (typeof error === 'object' && error !== null)
        ? error as PresenceRpcError
        : { message: 'Unknown presence RPC failure' }
      const transient = isTransientPresenceError(failure)
      this.failures += 1
      this.onFailure(failure, transient, this.failures === 1)
      const delay = transient ? presenceRetryDelay(this.failures) : HEARTBEAT_MS
      this.nextAttemptAt = Date.now() + delay
      this.schedule(delay)
    } finally {
      this.inFlight = false
    }
  }
}
