// Panel shell (UI/UX Brief §5): rounded frameless window with a bottom tab bar.
// Today is a placeholder until Phase 3; Log/Week/Memory arrive in later phases.
import { useEffect, useState } from 'react'
import { CalendarDays, Brain, ChartColumn, ListTodo, Settings as SettingsIcon } from 'lucide-react'
import type { PanelRoute } from '@shared/types'
import { Today } from './pages/Today'
import { SettingsPage } from './pages/Settings'
import { Placeholder } from './pages/Placeholder'

type Tab = Extract<PanelRoute, 'today' | 'log' | 'week' | 'memory' | 'settings'>

const TABS: { id: Tab; label: string; Icon: typeof ListTodo }[] = [
  { id: 'today', label: 'Today', Icon: ListTodo },
  { id: 'log', label: 'Log', Icon: CalendarDays },
  { id: 'week', label: 'Week', Icon: ChartColumn },
  { id: 'memory', label: 'Memory', Icon: Brain },
  { id: 'settings', label: 'Settings', Icon: SettingsIcon }
]

const isTab = (r: string): r is Tab => TABS.some((t) => t.id === r)

function initialRoute(): Tab {
  const hash = window.location.hash.replace('#', '')
  return isTab(hash) ? hash : 'today'
}

export default function App(): React.JSX.Element {
  const [route, setRoute] = useState<Tab>(initialRoute)
  const [entering, setEntering] = useState(true)

  useEffect(() => window.kokoro.on('nav:open', ({ route: r }) => isTab(r) && setRoute(r)), [])

  // 160 ms slide-up every time the panel is shown (UI/UX Brief §8).
  useEffect(() => {
    const onVis = (): void => {
      if (document.visibilityState === 'visible') {
        setEntering(false)
        requestAnimationFrame(() => setEntering(true))
      }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  // Esc hides the panel.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') void window.kokoro.panel.hide()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div
      className={`panel-shell flex h-screen flex-col overflow-hidden rounded-2xl border border-black/10 bg-panel ${
        entering ? 'panel-enter' : ''
      }`}
    >
      <main className="min-h-0 flex-1 overflow-y-auto">
        {route === 'today' && <Today onOpenSettings={() => setRoute('settings')} />}
        {route === 'log' && (
          <Placeholder
            title="Log"
            phase="v0.3"
            text="A timeline of your check-ins, focus blocks and breaks, day by day."
          />
        )}
        {route === 'week' && (
          <Placeholder
            title="Week"
            phase="v0.6"
            text="Hours per project, mood trend, your best focus hours and one honest observation."
          />
        )}
        {route === 'memory' && (
          <Placeholder
            title="What do you remember?"
            phase="v0.4"
            text="Everything Kokoro remembers about your plans, with edit, delete, export and forget."
          />
        )}
        {route === 'settings' && <SettingsPage />}
      </main>

      <nav
        className="grid grid-cols-5 border-t border-black/5 bg-surface px-2 py-1.5"
        aria-label="Panel sections"
      >
        {TABS.map(({ id, label, Icon }) => {
          const active = route === id
          return (
            <button
              key={id}
              onClick={() => setRoute(id)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-[11px] font-medium focus-visible:outline-2 focus-visible:outline-primary ${
                active ? 'text-primary' : 'text-muted hover:text-body'
              }`}
            >
              <Icon size={18} strokeWidth={active ? 2.25 : 1.75} aria-hidden />
              {label}
            </button>
          )
        })}
      </nav>
    </div>
  )
}
