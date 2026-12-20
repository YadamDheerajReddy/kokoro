import { describe, expect, it, vi } from 'vitest'
import { EventBus } from '../src/main/core/eventBus'
import { FakeClock, OffsetClock, localDay } from '../src/main/core/clock'

describe('EventBus', () => {
  it('delivers typed payloads to subscribers', () => {
    const bus = new EventBus()
    const seen: number[] = []
    bus.on('user.return', (p) => seen.push(p.awayMinutes))
    bus.emit('user.return', { awayMinutes: 23 })
    expect(seen).toEqual([23])
  })

  it('supports events without payloads', () => {
    const bus = new EventBus()
    const fn = vi.fn()
    bus.on('app.ready', fn)
    bus.emit('app.ready')
    expect(fn).toHaveBeenCalledOnce()
  })

  it('unsubscribes via the returned function and once()', () => {
    const bus = new EventBus()
    const a = vi.fn()
    const b = vi.fn()
    const off = bus.on('user.lock', a)
    bus.once('user.lock', b)
    bus.emit('user.lock')
    off()
    bus.emit('user.lock')
    expect(a).toHaveBeenCalledTimes(1)
    expect(b).toHaveBeenCalledTimes(1)
  })

  it('isolates a throwing listener from the others', () => {
    const onError = vi.fn()
    const bus = new EventBus(onError)
    const good = vi.fn()
    bus.on('user.unlock', () => {
      throw new Error('boom')
    })
    bus.on('user.unlock', good)
    bus.emit('user.unlock')
    expect(good).toHaveBeenCalledOnce()
    expect(onError).toHaveBeenCalledWith(expect.any(Error), 'user.unlock')
  })
})

describe('Clock', () => {
  it('FakeClock is fully controllable', () => {
    const clock = new FakeClock('2026-12-21T09:00:00')
    clock.advanceMinutes(90)
    expect(clock.now().getHours()).toBe(10)
    expect(clock.now().getMinutes()).toBe(30)
  })

  it('OffsetClock adds a time-travel offset to its base clock', () => {
    const base = new FakeClock('2026-12-21T09:00:00')
    const clock = new OffsetClock(base)
    clock.advance(30 * 60_000)
    expect(clock.now().getMinutes()).toBe(30)
    clock.reset()
    expect(clock.now().getMinutes()).toBe(0)
  })

  it('localDay uses the local calendar date', () => {
    expect(localDay(new Date(2026, 11, 21, 23, 59))).toBe('2026-12-21')
    expect(localDay(new Date(2026, 0, 5, 0, 1))).toBe('2026-01-05')
  })
})
