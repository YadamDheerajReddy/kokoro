// Template copy (TRD §7.3, UI/UX Brief §9): ≥ 8 variants per kind, picked randomly, never
// repeating the last 3 of that kind. Tone: warm, short, lightly cheeky, never guilt.

export const TEMPLATES = {
  pulse: [
    'What are you working on right now?',
    "Quick one: what's on your plate?",
    'What are we wrestling with?',
    'Status check! What has your attention?',
    "What's the thing in front of you right now?",
    'Tiny check-in: what are you up to?',
    'What are we building at the moment?',
    "Psst. What's keeping you busy?",
    'Remind me, what are you on right now?',
    'What did you sink your teeth into?'
  ],
  /** Softer pulse lines after two 😫 mood answers in a row (App Flow §6). */
  pulseSoft: [
    'Rough day? Small steps. What are you on right now?',
    "Go easy on yourself. What's in front of you?",
    'No pressure. What are you working on, if anything?',
    'One small thing at a time. What is it right now?',
    "Still with you. What's on your plate?",
    "Gentle check-in: what's happening over there?",
    "Small steps count. What's the current one?",
    'Hang in there. What are you poking at now?'
  ],
  mood: [
    'Quick vibe check?',
    'How are you feeling right now?',
    "Mood check! How's it going?",
    'How are we doing over there?',
    "Vibe report, please. How's your head?",
    'Energy levels? Be honest.',
    "How's the day treating you?",
    'Little weather report: how do you feel?',
    'On a scale of emoji, how are you?'
  ]
} as const satisfies Record<string, readonly string[]>

export type TemplateKind = keyof typeof TEMPLATES

const NO_REPEAT = 3

/** Picks template lines without repeating the last 3 per kind. Keeps history in memory. */
export class TemplatePicker {
  private history = new Map<TemplateKind, number[]>()

  constructor(private readonly random: () => number = Math.random) {}

  pick(kind: TemplateKind, vars: Record<string, string> = {}): string {
    const list = TEMPLATES[kind]
    const recent = this.history.get(kind) ?? []
    const options = list.map((_, i) => i).filter((i) => !recent.includes(i))
    const index = options[Math.floor(this.random() * options.length)] ?? 0
    this.history.set(kind, [...recent, index].slice(-NO_REPEAT))
    return fill(list[index]!, vars)
  }
}

export function fill(text: string, vars: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m)
}
