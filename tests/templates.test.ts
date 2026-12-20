import { describe, expect, it } from 'vitest'
import { TEMPLATES, TemplatePicker, fill } from '../src/main/ai/templates'

describe('templates', () => {
  it('has at least 8 variants per kind', () => {
    for (const [kind, list] of Object.entries(TEMPLATES)) {
      expect(list.length, kind).toBeGreaterThanOrEqual(8)
    }
  })

  it('never repeats any of the last 3 picks', () => {
    let seed = 7
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const picker = new TemplatePicker(rand)
    const picks = Array.from({ length: 200 }, () => picker.pick('pulse'))
    for (let i = 3; i < picks.length; i++) {
      expect(picks.slice(i - 3, i)).not.toContain(picks[i])
    }
  })

  it('keeps history separately per kind', () => {
    const picker = new TemplatePicker(() => 0)
    expect(picker.pick('pulse')).toBe(TEMPLATES.pulse[0])
    expect(picker.pick('mood')).toBe(TEMPLATES.mood[0])
    expect(picker.pick('pulse')).toBe(TEMPLATES.pulse[1])
  })

  it('fills {placeholders} and leaves unknown ones alone', () => {
    expect(fill('Hi {name}, {x}', { name: 'Bittu' })).toBe('Hi Bittu, {x}')
  })
})
