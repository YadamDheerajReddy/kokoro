// Scheduler (TRD §5.2): every 30 s it asks each service's due-checker for a BubbleRequest,
// queues them (one per kind), runs the pop-up gate in priority order and shows at most one.
import { BUBBLE_PRIORITY, TICK_MS, type BubbleKind } from '@shared/constants'
import type { Clock } from './clock'
import { DEFER_LONG_MS, type GateResult } from './rules'

export interface QueuedRequest {
  id: string
  kind: BubbleKind
  priority: number
  createdAt: Date
  /** DEFER_LONG pushes this forward by 20 min. */
  notBefore?: Date
  /** Silently drop the request after this time (e.g. mood window closed). */
  expiresAt?: Date
  meta: Record<string, unknown>
}

export interface DueRequest {
  kind: BubbleKind
  expiresAt?: Date
  meta?: Record<string, unknown>
}

/** Pure-ish function (now) → request | null, registered by a service. */
export type DueChecker = (now: Date) => DueRequest | null

export interface Presenter {
  /** A bubble is open right now. */
  isBusy(): boolean
  /** Show the bubble; return false if it could not be shown (it is then dropped). */
  show(req: QueuedRequest): boolean
}

export interface SchedulerHooks {
  /** Called when a request leaves the queue without being shown. */
  onDropped?(req: QueuedRequest, reason: string): void
  /** Called for every DEFER/DEFER_LONG (e.g. to log fullscreen_skip). */
  onDeferred?(req: QueuedRequest, gate: GateResult): void
}

let counter = 0
const newId = (kind: BubbleKind): string => `${kind}-${Date.now().toString(36)}-${++counter}`

export class Scheduler {
  private readonly checkers: DueChecker[] = []
  private queue: QueuedRequest[] = []
  private timer: NodeJS.Timeout | null = null

  constructor(
    private readonly clock: Clock,
    private readonly gate: (req: QueuedRequest, now: Date) => GateResult,
    private readonly presenter: Presenter,
    private readonly hooks: SchedulerHooks = {}
  ) {}

  register(checker: DueChecker): void {
    this.checkers.push(checker)
  }

  /** Queue a request directly (event-driven services, e.g. welcome back). */
  enqueue(due: DueRequest): QueuedRequest | null {
    if (this.has(due.kind)) return null
    const req: QueuedRequest = {
      id: newId(due.kind),
      kind: due.kind,
      priority: BUBBLE_PRIORITY[due.kind],
      createdAt: this.clock.now(),
      expiresAt: due.expiresAt,
      meta: due.meta ?? {}
    }
    this.queue.push(req)
    return req
  }

  /** Dev only: show a bubble now, skipping the gate (and replacing a queued one of that kind). */
  forceShow(kind: BubbleKind, meta: Record<string, unknown> = {}): boolean {
    if (this.presenter.isBusy()) return false
    this.queue = this.queue.filter((r) => r.kind !== kind)
    const req = this.enqueue({ kind, meta })!
    this.remove(req)
    return this.presenter.show(req)
  }

  has(kind: BubbleKind): boolean {
    return this.queue.some((r) => r.kind === kind)
  }

  pending(): readonly QueuedRequest[] {
    return [...this.queue].sort(byPriority)
  }

  /** One scheduling pass. Returns the request that was shown, if any. */
  tick(): QueuedRequest | null {
    const now = this.clock.now()

    for (const check of this.checkers) {
      const due = check(now)
      if (due) this.enqueue(due)
    }

    for (const req of [...this.queue]) {
      if (req.expiresAt && req.expiresAt.getTime() <= now.getTime()) {
        this.remove(req)
        this.hooks.onDropped?.(req, 'expired')
      }
    }

    if (this.presenter.isBusy()) return null

    for (const req of this.pending()) {
      if (req.notBefore && req.notBefore.getTime() > now.getTime()) continue
      const g = this.gate(req, now)
      switch (g.decision) {
        case 'DROP':
          this.remove(req)
          this.hooks.onDropped?.(req, g.reason)
          break
        case 'DEFER':
          this.hooks.onDeferred?.(req, g)
          break
        case 'DEFER_LONG':
          req.notBefore = new Date(now.getTime() + DEFER_LONG_MS)
          this.hooks.onDeferred?.(req, g)
          break
        case 'ALLOW':
          this.remove(req)
          if (this.presenter.show(req)) return req
          this.hooks.onDropped?.(req, 'not_shown')
          break
      }
    }
    return null
  }

  start(): void {
    this.stop()
    this.timer = setInterval(() => this.tick(), TICK_MS)
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  private remove(req: QueuedRequest): void {
    this.queue = this.queue.filter((r) => r !== req)
  }
}

function byPriority(a: QueuedRequest, b: QueuedRequest): number {
  return b.priority - a.priority || a.createdAt.getTime() - b.createdAt.getTime()
}
