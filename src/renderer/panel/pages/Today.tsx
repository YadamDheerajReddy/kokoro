// Today page — placeholder layout for v0.1 (UI/UX Brief §5.1). Top 3, the timeline and
// "Done for today" come alive in Phase 3; focus buttons in Phase 5.
import { useEffect, useState } from 'react'
import { format } from 'date-fns'
import type { Settings } from '@shared/schemas'

const MODE_LABEL: Record<Settings['mode'], string> = {
  chill: 'Chill',
  balanced: 'Balanced',
  coach: 'Coach'
}

export function Today(props: { onOpenSettings: () => void }): React.JSX.Element {
  const [mode, setMode] = useState<Settings['mode'] | null>(null)
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    void window.kokoro.settings.get('mode').then(setMode)
    const onVis = (): void => {
      if (document.visibilityState === 'visible') {
        setNow(new Date())
        void window.kokoro.settings.get('mode').then(setMode)
      }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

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
        <p className="text-muted">Nothing logged yet — check-ins start in v0.2.</p>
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
