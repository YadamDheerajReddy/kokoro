// Typed in-process event bus (TRD §5.1) — a small hand-written mitt-style emitter.
import type { BubbleKind } from '@shared/constants'
import type { Outcome } from '@shared/types'
import type { SettingKey } from '@shared/schemas'

export interface KokoroEvents {
  'app.ready': undefined
  'day.start': { day: string }
  'user.idle': { since: Date }
  'user.return': { awayMinutes: number }
  'user.lock': undefined
  'user.unlock': undefined
  'focus.started': { sessionId: number; minutes: number }
  'focus.drift': { sessionId: number; app: string; seconds: number }
  'focus.ended': { sessionId: number; reason: 'completed' | 'stopped' | 'idle' | 'quit' }
  'bubble.shown': { id: string; kind: BubbleKind }
  'bubble.answered': { id: string; kind: BubbleKind; value?: string }
  'bubble.dismissed': { id: string; kind: BubbleKind }
  'bubble.ignored': { id: string; kind: BubbleKind; outcome?: Outcome }
  'task.completed': { taskId: number }
  'settings.changed': { key: SettingKey; value: unknown }
  tick: { now: Date }
}

export type EventName = keyof KokoroEvents
type Handler<E extends EventName> = (payload: KokoroEvents[E]) => void

export class EventBus {
  private handlers = new Map<EventName, Set<Handler<EventName>>>()

  constructor(private readonly onError: (err: unknown, event: EventName) => void = () => {}) {}

  on<E extends EventName>(event: E, handler: Handler<E>): () => void {
    let set = this.handlers.get(event)
    if (!set) {
      set = new Set()
      this.handlers.set(event, set)
    }
    set.add(handler as Handler<EventName>)
    return () => this.off(event, handler)
  }

  once<E extends EventName>(event: E, handler: Handler<E>): () => void {
    const off = this.on(event, (payload) => {
      off()
      handler(payload)
    })
    return off
  }

  off<E extends EventName>(event: E, handler: Handler<E>): void {
    this.handlers.get(event)?.delete(handler as Handler<EventName>)
  }

  emit<E extends EventName>(
    event: E,
    ...args: KokoroEvents[E] extends undefined ? [] : [KokoroEvents[E]]
  ): void {
    const set = this.handlers.get(event)
    if (!set) return
    // Copy so handlers that unsubscribe during emit don't break iteration.
    for (const handler of [...set]) {
      try {
        handler(args[0] as KokoroEvents[EventName])
      } catch (err) {
        // One misbehaving listener must never take down the others (TRD §10).
        this.onError(err, event)
      }
    }
  }

  clear(): void {
    this.handlers.clear()
  }
}
