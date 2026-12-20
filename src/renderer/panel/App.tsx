// Phase 0 panel: a diagnostics page that proves the foundations work — database + migrations,
// and an IPC round-trip with zod validation. The real Today/Log/Week/Memory/Settings pages
// replace this from Phase 1 onwards (UI/UX Brief §5).
import { useCallback, useEffect, useState } from 'react'
import type { Settings } from '@shared/schemas'
import type { AppInfo } from '@shared/types'

const MODES: Settings['mode'][] = ['chill', 'balanced', 'coach']

type Check = { state: 'idle' | 'ok' | 'fail'; detail: string }

export default function App(): React.JSX.Element {
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [validation, setValidation] = useState<Check>({ state: 'idle', detail: '' })
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    try {
      const [i, s] = await Promise.all([window.kokoro.app.info(), window.kokoro.settings.getAll()])
      setInfo(i)
      setSettings(s)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const cycleMode = async (): Promise<void> => {
    if (!settings) return
    const next = MODES[(MODES.indexOf(settings.mode) + 1) % MODES.length]!
    await window.kokoro.settings.set('mode', next)
    await refresh()
  }

  const sendInvalid = async (): Promise<void> => {
    try {
      await window.kokoro.debug.rawSettingsSet({ key: 'mode', value: 'turbo' })
      setValidation({
        state: 'fail',
        detail: 'Invalid payload was accepted — validation is broken.'
      })
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      setValidation({
        state: 'ok',
        detail: msg.replace(/^Error invoking remote method '[^']+': /, '')
      })
    }
  }

  const expectedTables = [
    'checkins',
    'events',
    'memories',
    'projects',
    'save_points',
    'sessions',
    'settings',
    'summaries',
    'tasks'
  ]
  const missing = info ? expectedTables.filter((t) => !info.tables.includes(t)) : []

  return (
    <div className="flex h-screen flex-col overflow-hidden rounded-2xl border border-black/5 bg-panel">
      <header
        className="flex items-center justify-between border-b border-black/5 px-5 py-4"
        style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
      >
        <div>
          <p className="text-xs font-semibold tracking-widest text-primary">KOKORO · PHASE 0</p>
          <h1 className="text-lg font-semibold text-ink">Foundations check</h1>
        </div>
        <button
          onClick={() => void window.kokoro.app.quit()}
          className="rounded-lg px-3 py-1.5 text-sm text-muted hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-primary"
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        >
          Quit
        </button>
      </header>

      <main className="flex-1 space-y-4 overflow-y-auto p-5 text-sm">
        {error && (
          <Card title="Error" tone="fail">
            {error}
          </Card>
        )}

        <Card
          title="Database"
          tone={info ? (info.userVersion === 1 && missing.length === 0 ? 'ok' : 'fail') : 'idle'}
        >
          {info ? (
            <dl className="space-y-1">
              <Row label="user_version" value={String(info.userVersion)} />
              <Row label="tables" value={`${info.tables.length} (${info.tables.join(', ')})`} />
              {missing.length > 0 && <Row label="missing" value={missing.join(', ')} />}
              <Row label="file" value={info.dbPath} mono />
            </dl>
          ) : (
            'Loading…'
          )}
        </Card>

        <Card title="IPC round-trip: settings:get" tone={settings ? 'ok' : 'idle'}>
          {settings ? (
            <dl className="space-y-1">
              <Row label="mode" value={settings.mode} />
              <Row
                label="workHours"
                value={`${settings.workHours.start}–${settings.workHours.end}`}
              />
              <Row label="ai.model" value={settings['ai.model']} />
              <Row label="avatar.scale" value={`${settings['avatar.scale']}×`} />
            </dl>
          ) : (
            'Loading…'
          )}
          <button onClick={() => void cycleMode()} className="btn mt-3">
            Change mode (settings:set → persists)
          </button>
        </Card>

        <Card title="zod validation" tone={validation.state}>
          <p className="text-muted">
            Sends <code>{"{ key: 'mode', value: 'turbo' }"}</code> — main must reject it.
          </p>
          {validation.detail && <p className="mt-2 break-words">{validation.detail}</p>}
          <button onClick={() => void sendInvalid()} className="btn mt-3">
            Send invalid payload
          </button>
        </Card>

        {info && (
          <p className="text-xs text-muted">
            v{info.version} · Electron {info.electron} · {info.isDev ? 'dev' : 'packaged'}
          </p>
        )}
      </main>
    </div>
  )
}

function Card(props: {
  title: string
  tone: 'idle' | 'ok' | 'fail'
  children: React.ReactNode
}): React.JSX.Element {
  const badge = { idle: '…', ok: 'PASS', fail: 'FAIL' }[props.tone]
  const badgeClass = {
    idle: 'bg-black/5 text-muted',
    ok: 'bg-success/10 text-success',
    fail: 'bg-danger/10 text-danger'
  }[props.tone]
  return (
    <section className="rounded-2xl bg-surface p-4 shadow-sm ring-1 ring-black/5">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-semibold text-ink">{props.title}</h2>
        <span className={`rounded-lg px-2 py-0.5 text-xs font-semibold ${badgeClass}`}>
          {badge}
        </span>
      </div>
      {props.children}
    </section>
  )
}

function Row(props: { label: string; value: string; mono?: boolean }): React.JSX.Element {
  return (
    <div className="flex gap-3">
      <dt className="w-28 shrink-0 text-muted">{props.label}</dt>
      <dd className={`min-w-0 break-all ${props.mono ? 'font-mono text-xs' : ''}`}>
        {props.value}
      </dd>
    </div>
  )
}
