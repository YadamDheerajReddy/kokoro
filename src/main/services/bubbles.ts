// Bubble lifecycle (TRD §5.4): shown → answered | dismissed | ignored → closed.
// Owns the one open bubble, writes events, updates back-off and drives the talk animation.
import type { BubbleAction, BubbleShowPayload, Outcome } from '@shared/types'
import { OTHER_REPLY } from '@shared/types'
import type { Clock } from '../core/clock'
import { localDay } from '../core/clock'
import type { EventBus } from '../core/eventBus'
import { backoffForDay, recordOutcome } from '../core/backoff'
import type { Presenter, QueuedRequest } from '../core/scheduler'
import type { EventsRepo } from '../db/repos/eventsRepo'
import type { SettingsRepo } from '../db/repos/settingsRepo'
import type { BubbleSpec, CheckinService } from './checkins'
import { log } from '../logger'

export const AUTO_HIDE_SEC = 45
/** Safety net if the avatar renderer dies with a bubble open (the renderer owns the 45 s). */
const SAFETY_MS = 10 * 60_000

export interface BubbleView {
  send(payload: BubbleShowPayload): void
  hide(id: string): void
  setTalking(talking: boolean): void
  setBackoff(active: boolean): void
  /** Give the keyboard back once the bubble is gone. */
  releaseFocus(): void
}

export interface BubbleDeps {
  clock: Clock
  bus: EventBus
  events: EventsRepo
  settings: SettingsRepo
  checkins: CheckinService
  view: BubbleView
  /** Called after any outcome is saved (panel refresh). */
  onChanged?: () => void
}

export interface RespondInput {
  id: string
  action: BubbleAction
  value?: string
  typed?: boolean
}

interface Open {
  req: QueuedRequest
  spec: BubbleSpec
  timer: NodeJS.Timeout
}

export class BubbleController implements Presenter {
  private open: Open | null = null
  lastBubbleAt: Date | null

  constructor(private readonly d: BubbleDeps) {
    // Restore the 20-minute rule across restarts from the events log.
    const since = new Date(d.clock.now().getTime() - 24 * 3600_000).toISOString()
    const shown = d.events.listByKindSince('bubble_shown', since)
    const last = shown[shown.length - 1]
    this.lastBubbleAt = last ? new Date(last.createdAt) : null
  }

  isBusy(): boolean {
    return this.open !== null
  }

  currentKind(): string | null {
    return this.open?.req.kind ?? null
  }

  backoffActive(now: Date = this.d.clock.now()): boolean {
    return backoffForDay(this.d.settings.get('backoff'), localDay(now)).active
  }

  show(req: QueuedRequest): boolean {
    if (this.open) return false
    const spec = this.d.checkins.build(req)
    if (!spec) return false

    const timer = setTimeout(() => {
      log.warn(`[bubble] no response from avatar window for ${req.kind}; closing as ignored`)
      this.respond({ id: req.id, action: 'timeout' })
    }, SAFETY_MS)
    this.open = { req, spec, timer }
    this.lastBubbleAt = this.d.clock.now()

    this.d.events.append('bubble_shown', { kind: req.kind })
    this.d.view.setTalking(true)
    this.d.view.send({
      id: req.id,
      kind: req.kind,
      text: spec.text,
      quickReplies: spec.quickReplies,
      allowText: spec.allowText,
      autoHideSec: AUTO_HIDE_SEC,
      emojiReplies: spec.emojiReplies
    })
    this.d.bus.emit('bubble.shown', { id: req.id, kind: req.kind })
    return true
  }

  /** The avatar renderer reports what the user did (bubble:respond). */
  respond(input: RespondInput): void {
    const open = this.open
    if (!open || open.req.id !== input.id) return // stale or duplicate response
    if (input.action === 'reply' && (!input.value || input.value === OTHER_REPLY)) return

    const outcome: Outcome =
      input.action === 'reply' ? 'answered' : input.action === 'dismiss' ? 'dismissed' : 'ignored'
    this.close(outcome, { value: input.value ?? '', typed: input.typed ?? false }, true)
  }

  /**
   * Close the open bubble from main (e.g. the user chose "Leave me alone" while it was up).
   * Saved as dismissed but not counted toward back-off.
   */
  closeQuietly(): void {
    if (this.open) this.close('dismissed', undefined, false)
  }

  private close(
    outcome: Outcome,
    reply: { value: string; typed: boolean } | undefined,
    countForBackoff: boolean
  ): void {
    const open = this.open!
    clearTimeout(open.timer)
    this.open = null
    const { req, spec } = open

    try {
      this.d.checkins.onOutcome(req, spec, outcome, outcome === 'answered' ? reply : undefined)
    } catch (err) {
      log.error(`[bubble] could not save ${req.kind} outcome`, err)
    }

    if (outcome === 'dismissed') this.d.events.append('dismiss', { kind: req.kind })
    if (outcome === 'ignored') this.d.events.append('ignore', { kind: req.kind })

    if (countForBackoff) this.updateBackoff(outcome)

    this.d.view.hide(req.id)
    this.d.view.setTalking(false)
    this.d.view.releaseFocus()

    if (outcome === 'answered') {
      this.d.bus.emit('bubble.answered', { id: req.id, kind: req.kind })
    } else if (outcome === 'dismissed') {
      this.d.bus.emit('bubble.dismissed', { id: req.id, kind: req.kind })
    } else {
      this.d.bus.emit('bubble.ignored', { id: req.id, kind: req.kind, outcome })
    }
    this.d.onChanged?.()
  }

  private updateBackoff(outcome: Outcome): void {
    const day = localDay(this.d.clock.now())
    const { state, change } = recordOutcome(this.d.settings.get('backoff'), outcome, day)
    this.d.settings.set('backoff', state)
    if (change === 'on') this.d.events.append('backoff_on', {})
    if (change === 'off') this.d.events.append('backoff_off', {})
    if (change) this.d.view.setBackoff(state.active)
  }
}
