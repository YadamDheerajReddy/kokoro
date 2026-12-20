// Speech bubble (UI/UX Brief §3): one line, quick replies, optional text box, ×, 45 s auto-hide
// with a progress line, keyboard 1/2/3 · Esc · Enter. The tail points at Kokoro's head.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { X, CornerDownLeft } from 'lucide-react'
import { OTHER_REPLY, type AvatarSide, type BubbleShowPayload } from '@shared/types'
import type { BubbleAction } from '@shared/types'

interface Props {
  bubble: BubbleShowPayload
  side: AvatarSide
  /** Horizontal centre of the character's head, from the bubble's anchor edge, in px. */
  tailOffset: number
  reducedMotion: boolean
  onRespond: (action: BubbleAction, value?: string, typed?: boolean) => void
  onHover: (hovering: boolean) => void
  onSize: (height: number) => void
}

const EXIT_MS = 120

export function Bubble(props: Props): React.JSX.Element {
  const { bubble, side, reducedMotion, onRespond, onHover, onSize } = props
  const [showText, setShowText] = useState(bubble.allowText)
  const [text, setText] = useState('')
  const [closing, setClosing] = useState(false)
  const [paused, setPaused] = useState(false)
  const [engaged, setEngaged] = useState(false) // typed or opened the text box → no auto-hide
  const [remaining, setRemaining] = useState(bubble.autoHideSec * 1000)
  const remainingRef = useRef(bubble.autoHideSec * 1000)
  const root = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const done = useRef(false)

  const finish = useCallback(
    (action: BubbleAction, value?: string, typed?: boolean) => {
      if (done.current) return
      done.current = true
      setClosing(true)
      window.setTimeout(() => onRespond(action, value, typed), reducedMotion ? 0 : EXIT_MS)
    },
    [onRespond, reducedMotion]
  )

  // Report our height so main can grow the window to fit.
  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    // offsetHeight ignores the enter animation's scale; +16 px leaves room for the soft shadow.
    const report = (): void => onSize(el.offsetHeight + 16)
    report()
    const ro = new ResizeObserver(report)
    ro.observe(el)
    return () => ro.disconnect()
  }, [onSize])

  // 45 s auto-hide; paused while hovered, stopped once the user starts typing.
  useEffect(() => {
    if (paused || engaged || closing) return
    const started = Date.now()
    const start = remainingRef.current // resume where a hover pause left off
    const id = window.setInterval(() => {
      const left = Math.max(0, start - (Date.now() - started))
      remainingRef.current = left
      setRemaining(left)
      if (left <= 0) {
        window.clearInterval(id)
        finish('timeout')
      }
    }, 250)
    return () => window.clearInterval(id)
  }, [paused, engaged, closing, finish])

  const pick = useCallback(
    (value: string) => {
      if (value === OTHER_REPLY) {
        setShowText(true)
        setEngaged(true)
        void window.kokoro.avatar.focusInput().then(() => input.current?.focus())
        return
      }
      finish('reply', value, false)
    },
    [finish]
  )

  const submit = useCallback(() => {
    const t = text.trim()
    if (t) finish('reply', t, true)
  }, [text, finish])

  // Keyboard (only works once the window has focus, i.e. after clicking the text box).
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault()
        finish('dismiss')
        return
      }
      if (document.activeElement === input.current) return
      const n = Number(e.key)
      const reply = bubble.quickReplies[n - 1]
      if (n >= 1 && n <= 3 && reply) pick(reply.value)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [bubble.quickReplies, finish, pick])

  const progress = remaining / (bubble.autoHideSec * 1000)
  const anchor = side === 'right' ? { right: 0 } : { left: 0 }
  const tail = side === 'right' ? { right: props.tailOffset - 7 } : { left: props.tailOffset - 7 }

  return (
    <div
      ref={root}
      className={`bubble ${closing ? 'bubble-exit' : 'bubble-enter'} ${reducedMotion ? 'no-motion' : ''}`}
      style={{ ...anchor, transformOrigin: side === 'right' ? 'bottom right' : 'bottom left' }}
      role="dialog"
      aria-label="Kokoro"
      onMouseEnter={() => {
        setPaused(true)
        onHover(true)
      }}
      onMouseLeave={() => {
        setPaused(false)
        onHover(false)
      }}
    >
      <div className="flex items-start gap-2">
        <p className="bubble-text flex-1">{bubble.text}</p>
        <button
          className="bubble-close"
          aria-label="Dismiss"
          title="Dismiss (Esc)"
          onClick={() => finish('dismiss')}
        >
          <X size={14} strokeWidth={2.25} aria-hidden />
        </button>
      </div>

      {bubble.quickReplies.length > 0 && (
        <div className={bubble.emojiReplies ? 'bubble-emoji-row' : 'bubble-replies'}>
          {bubble.quickReplies
            .filter((r) => !(showText && r.value === OTHER_REPLY))
            .map((r, i) => (
              <button
                key={r.value}
                className={bubble.emojiReplies ? 'bubble-emoji' : 'bubble-pill'}
                aria-label={r.ariaLabel ?? r.label}
                title={i < 3 ? `${r.ariaLabel ?? r.label} (${i + 1})` : r.ariaLabel}
                onClick={() => pick(r.value)}
              >
                {r.label}
              </button>
            ))}
        </div>
      )}

      {showText && (
        <form
          className="bubble-input-row"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <input
            ref={input}
            className="bubble-input"
            value={text}
            maxLength={500}
            placeholder="Type it here…"
            aria-label="Your answer"
            onMouseDown={() => {
              setEngaged(true)
              void window.kokoro.avatar.focusInput()
            }}
            onChange={(e) => {
              setEngaged(true)
              setText(e.target.value)
            }}
          />
          <button className="bubble-send" type="submit" aria-label="Send" disabled={!text.trim()}>
            <CornerDownLeft size={14} aria-hidden />
          </button>
        </form>
      )}

      {!engaged && (
        <div className="bubble-progress" aria-hidden>
          <div style={{ transform: `scaleX(${progress})` }} />
        </div>
      )}
      <span className="bubble-tail" style={tail} aria-hidden />
    </div>
  )
}
