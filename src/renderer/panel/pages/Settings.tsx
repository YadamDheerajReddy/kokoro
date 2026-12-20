// Settings — v0.1 has General (character size, reduced motion) and Diagnostics.
// The full Settings page (UI/UX Brief §5.6) grows section by section in later phases.
import { useCallback, useEffect, useState } from 'react'
import type { Settings } from '@shared/schemas'
import type { AppInfo } from '@shared/types'

const MODES: Settings['mode'][] = ['chill', 'balanced', 'coach']

export function SettingsPage(): React.JSX.Element {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [validation, setValidation] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    const [s, i] = await Promise.all([window.kokoro.settings.getAll(), window.kokoro.app.info()])
    setSettings(s)
    setInfo(i)
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const set = async <K extends keyof Settings>(key: K, value: Settings[K]): Promise<void> => {
    await window.kokoro.settings.set(key, value)
    await refresh()
  }

  const sendInvalid = async (): Promise<void> => {
    try {
      await window.kokoro.debug.rawSettingsSet({ key: 'mode', value: 'turbo' })
      setValidation('FAIL — the invalid payload was accepted.')
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      setValidation('PASS — ' + msg.replace(/^Error invoking remote method '[^']+': /, ''))
    }
  }

  if (!settings) return <p className="p-5 text-sm text-muted">Loading…</p>

  return (
    <div className="space-y-5 p-5 text-sm">
      <h1 className="text-lg font-semibold text-ink">Settings</h1>

      <Section title="General">
        <Field label="Character size">
          <Segmented
            value={settings['avatar.scale']}
            options={[
              { value: 2, label: 'Small' },
              { value: 3, label: 'Medium' },
              { value: 4, label: 'Large' }
            ]}
            onChange={(v) => void set('avatar.scale', v)}
          />
        </Field>
        <Field label="Reduced motion">
          <Segmented
            value={settings['ui.reducedMotion']}
            options={[
              { value: 'system', label: 'System' },
              { value: 'on', label: 'On' },
              { value: 'off', label: 'Off' }
            ]}
            onChange={(v) => void set('ui.reducedMotion', v)}
          />
        </Field>
      </Section>

      <Section title="Schedule">
        <Field label="Nudge mode">
          <Segmented
            value={settings.mode}
            options={MODES.map((m) => ({ value: m, label: m[0]!.toUpperCase() + m.slice(1) }))}
            onChange={(v) => void set('mode', v)}
          />
        </Field>
        <p className="text-xs text-muted">
          Work hours, wrap-up time and more arrive with check-ins in v0.2–v0.3.
        </p>
      </Section>

      <Section title="Diagnostics">
        {info && (
          <dl className="space-y-1 text-xs">
            <Row
              label="Version"
              value={`${info.version} · Electron ${info.electron} · ${info.isDev ? 'dev' : 'packaged'}`}
            />
            <Row label="Database" value={`v${info.userVersion} · ${info.tables.length} tables`} />
            <Row label="Data file" value={info.dbPath} mono />
          </dl>
        )}
        <button onClick={() => void sendInvalid()} className="btn mt-2">
          Test IPC validation
        </button>
        {validation && <p className="mt-2 break-words text-xs">{validation}</p>}
      </Section>

      <button
        onClick={() => void window.kokoro.app.quit()}
        className="w-full rounded-lg border border-danger/30 px-3 py-2 text-sm font-medium text-danger hover:bg-danger/5 focus-visible:outline-2 focus-visible:outline-danger"
      >
        Quit Kokoro
      </button>
    </div>
  )
}

function Section(props: { title: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <section className="space-y-3 rounded-2xl bg-surface p-4 shadow-sm ring-1 ring-black/5">
      <h2 className="text-xs font-semibold tracking-wider text-muted uppercase">{props.title}</h2>
      {props.children}
    </section>
  )
}

function Field(props: { label: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-body">{props.label}</span>
      {props.children}
    </div>
  )
}

function Segmented<T extends string | number>(props: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
}): React.JSX.Element {
  return (
    <div role="radiogroup" className="inline-flex rounded-lg bg-black/5 p-0.5">
      {props.options.map((o) => {
        const active = o.value === props.value
        return (
          <button
            key={String(o.value)}
            role="radio"
            aria-checked={active}
            onClick={() => props.onChange(o.value)}
            className={`rounded-md px-2.5 py-1 text-xs font-medium focus-visible:outline-2 focus-visible:outline-primary ${
              active ? 'bg-surface text-primary shadow-sm' : 'text-muted hover:text-body'
            }`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

function Row(props: { label: string; value: string; mono?: boolean }): React.JSX.Element {
  return (
    <div className="flex gap-3">
      <dt className="w-20 shrink-0 text-muted">{props.label}</dt>
      <dd className={`min-w-0 break-all ${props.mono ? 'font-mono' : ''}`}>{props.value}</dd>
    </div>
  )
}
