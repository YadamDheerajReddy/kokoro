// Today page (UI/UX Brief §5.1). v0.2 adds the "Today so far" timeline of check-ins and a status
// line (snoozed / back-off / next pulse). Top 3 and "Done for today" come alive in Phase 3;
// focus buttons in Phase 5.
import { useCallback, useEffect, useState } from 'react'
import { format } from 'date-fns'
import type { Settings } from '@shared/schemas'
import type { CheckinView, StatusView } from '@shared/types'

const MODE_LABEL: Record<Settings['mode'], string> = {
  chill: 'Chill',
  balanced: 'Balanced',
  coach: 'Coach'
}

const TYPE_LABEL: Partial<Record<CheckinView['type'], string>> = {
  pulse: 'Pulse',
  mood: 'Mood',
  body: 'Body',
  late_night: 'Late night'
}

const hhmm = (iso: string): string => format(new Date(iso), 'HH:mm')

export function Today(props: { onOpenSettings: () => void }): React.JSX.Element {
  const [mode, setMode] = useState<Settings['mode'] | null>(null)
  const [now, setNow] = useState(() => new Date())
  const [checkins, setCheckins] = useState<CheckinView[]>([])
  const [status, setStatus] = useState<StatusView | null>(null)

  const refresh = useCallback(async () => {
    const [m, c, s] = await Promise.all([
      window.kokoro.settings.get('mode'),
      window.kokoro.checkins.today(),
      window.kokoro.status.get()
    ])
    setMode(m)
    setCheckins(c)
    setStatus(s)
    setNow(new Date(Date.now() + s.clockOffsetMin * 60_000))
  }, [])

  useEffect(() => {
    void refresh()
    const off = window.kokoro.on('state:changed', ({ topic }) => {
      if (topic === 'checkins' || topic === 'status' || topic === 'settings') void refresh()
    })
    const onVis = (): void => {
      if (document.visibilityState === 'visible') void refresh()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      off()
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [refresh])

  return (
    <div className="space-y-4 p-5 text-sm">
      <header className="flex items-center justify-between">
        <h1 className="text-base font-semibold text-ink">{format(now, 'EEEE, d MMM')}</h1>
        {mode && (
          <button
            onClick={props.onOpenSettings}
            className="rounded-lg bg-primary-soft px-2.5 py-1 text-xs font-medium text-[#4b33c7] hover:bg-[#e6e0ff] focus-visible:outline-2 focus-visible:outline-primary"
            title="Change nudge mode in Settings"
          >
            {MODE_LABEL[mode]}
          </button>
        )}
      </header>

      {status && <StatusLine status={status} />}

      <section>
        <h2 className="mb-2 text-xs font-semibold tracking-wider text-muted">TOP 3</h2>
        <div className="rounded-2xl border border-dashed border-primary/30 bg-primary-soft/60 p-4">
          <p className="text-body">Your top 3 for today will live here.</p>
          <p className="mt-1 text-xs text-muted">
            Planning, ticking off and carry-over arrive in v0.3.
          </p>
        </div>
      </section>

      <section className="flex gap-2">
        {[25, 50, 90].map((m, i) => (
          <button
            key={m}
            disabled
            className="btn flex-1 cursor-not-allowed opacity-50"
            title="Focus blocks arrive in v0.5"
          >
            {i === 0 ? `▶ Focus ${m}` : m}
          </button>
        ))}
      </section>

      <section>
        <h2 className="mb-2 text-xs font-semibold tracking-wider text-muted">TODAY SO FAR</h2>
        {checkins.length === 0 ? (
          <p className="text-muted">Nothing yet. Kokoro will check in during work hours.</p>
        ) : (
          <ol className="space-y-1.5">
            {checkins.map((c) => (
              <li key={c.id} className="flex items-baseline gap-3">
                <span className="w-10 shrink-0 font-mono text-xs text-muted">
                  {hhmm(c.createdAt)}
                </span>
                <span className="w-16 shrink-0 text-xs font-medium text-body">
                  {TYPE_LABEL[c.type] ?? c.type}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {c.outcome === 'answered' ? (
                    <span className="text-ink">{c.answer}</span>
                  ) : (
                    <span className="text-muted italic">
                      {c.outcome === 'dismissed' ? 'dismissed' : 'no answer'}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <button
        disabled
        className="btn w-full cursor-not-allowed opacity-50"
        title="Wrap-up arrives in v0.3"
      >
        Done for today →
      </button>
    </div>
  )
}

function StatusLine({ status }: { status: StatusView }): React.JSX.Element | null {
  const parts: string[] = []
  if (status.paused) parts.push('Paused: no check-ins until you resume from the tray.')
  else if (status.snoozeUntil) parts.push(`Leaving you alone until ${hhmm(status.snoozeUntil)}.`)
  if (status.backoff) parts.push("Backing off a bit today — you've been busy.")
  if (!status.paused && !status.snoozeUntil && status.nextPulseAt) {
    parts.push(`Next check-in around ${hhmm(status.nextPulseAt)}.`)
  }
  if (status.clockOffsetMin) parts.push(`Dev: time travel +${status.clockOffsetMin} min.`)
  if (parts.length === 0) return null
  return (
    <p className="rounded-xl bg-surface px-3 py-2 text-xs text-muted ring-1 ring-black/5">
      {parts.join(' ')}
    </p>
  )
}
