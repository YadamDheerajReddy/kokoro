// Hit-testing and custom drag for the avatar (TRD §4.1).
// - Hovering the sprite makes the window catch the mouse; leaving makes it click-through again.
// - Pointer drag sends screen-space deltas to main (batched per animation frame).
// - A press that moves less than 4 px counts as a click.
import { useCallback, useMemo, useRef } from 'react'

const CLICK_THRESHOLD_PX = 4

export function useAvatarPointer() {
  const start = useRef<{ x: number; y: number } | null>(null)
  const last = useRef({ x: 0, y: 0 })
  const dragging = useRef(false)
  const pending = useRef({ dx: 0, dy: 0 })
  const frame = useRef<number | null>(null)
  const hovering = useRef(false)

  const flush = useCallback(() => {
    frame.current = null
    const { dx, dy } = pending.current
    pending.current = { dx: 0, dy: 0 }
    if (dx || dy) void window.kokoro.avatar.drag(dx, dy)
  }, [])

  const onMouseEnter = useCallback(() => {
    hovering.current = true
    void window.kokoro.avatar.setInteractive(true)
  }, [])

  const onMouseLeave = useCallback(() => {
    hovering.current = false
    if (!start.current) void window.kokoro.avatar.setInteractive(false)
  }, [])

  const onPointerDown = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    start.current = { x: e.screenX, y: e.screenY }
    last.current = { x: e.screenX, y: e.screenY }
    dragging.current = false
  }, [])

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const s = start.current
      if (!s) return
      if (!dragging.current && Math.hypot(e.screenX - s.x, e.screenY - s.y) >= CLICK_THRESHOLD_PX) {
        dragging.current = true
      }
      if (!dragging.current) return
      pending.current.dx += e.screenX - last.current.x
      pending.current.dy += e.screenY - last.current.y
      last.current = { x: e.screenX, y: e.screenY }
      frame.current ??= requestAnimationFrame(flush)
    },
    [flush]
  )

  const onPointerUp = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (!start.current) return
      start.current = null
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId)
      }
      if (dragging.current) {
        if (frame.current !== null) {
          cancelAnimationFrame(frame.current)
          flush()
        }
        dragging.current = false
        void window.kokoro.avatar.dragEnd()
        // The cursor may have slipped off the sprite during the drag.
        const r = e.currentTarget.getBoundingClientRect()
        const inside =
          e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
        if (!inside) void window.kokoro.avatar.setInteractive(false)
      } else {
        void window.kokoro.avatar.click()
      }
    },
    [flush]
  )

  const onContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    void window.kokoro.avatar.contextMenu()
  }, [])

  const isHovering = useCallback(() => hovering.current || start.current !== null, [])

  return useMemo(
    () => ({
      handlers: {
        onMouseEnter,
        onMouseLeave,
        onPointerDown,
        onPointerMove,
        onPointerUp,
        onPointerCancel: onPointerUp,
        onContextMenu
      },
      isHovering
    }),
    [
      onMouseEnter,
      onMouseLeave,
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onContextMenu,
      isHovering
    ]
  )
}
