import { useEffect, useRef } from 'react'

// Delegate to the page so controls added when the assistant opens work too.
export function useMagneticControls() {
  const rootRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const hover = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)')
    const mobile = window.matchMedia('(max-width: 767px) and (prefers-reduced-motion: no-preference)')
    let active: HTMLElement | null = null
    let touchId: number | null = null

    const reset = () => {
      touchId = null
      if (!active) return
      active.style.removeProperty('--pull-x')
      active.style.removeProperty('--pull-y')
      delete active.dataset.magneticPress
      active = null
    }
    const controlAt = (event: PointerEvent) => event.target instanceof Element
      ? event.target.closest<HTMLElement>('button:enabled, a[href]') : null

    const pull = (control: HTMLElement, event: PointerEvent) => {
      const rect = control.getBoundingClientRect()
      const strength = event.pointerType === 'touch' ? 0.28 : 0.16
      const offset = (delta: number) => `${Math.max(-5, Math.min(5, delta * strength))}px`
      control.style.setProperty('--pull-x', offset(event.clientX - rect.left - rect.width / 2))
      control.style.setProperty('--pull-y', offset(event.clientY - rect.top - rect.height / 2))
    }
    const press = (event: PointerEvent) => {
      if (event.pointerType !== 'touch' || !event.isPrimary || !mobile.matches) return
      reset()
      active = controlAt(event)
      if (!active) return
      touchId = event.pointerId
      active.dataset.magneticPress = ''
      pull(active, event)
    }
    const move = (event: PointerEvent) => {
      if (event.pointerType === 'touch') {
        if (event.pointerId === touchId && active) pull(active, event)
        return
      }
      const control = controlAt(event)
      if (control !== active) reset()
      if (!control || !hover.matches || control.closest('[data-magnetic-wrapper]')) return
      active = control
      pull(control, event)
    }
    const release = (event: PointerEvent) => {
      if (event.pointerId === touchId) reset()
    }
    const leave = (event: PointerEvent) => {
      if (!(event.relatedTarget instanceof Node) || !active?.contains(event.relatedTarget)) reset()
    }
    root.addEventListener('pointerdown', press, { passive: true })
    root.addEventListener('pointermove', move, { passive: true })
    root.addEventListener('pointerout', leave)
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', reset)
    hover.addEventListener('change', reset)
    mobile.addEventListener('change', reset)
    return () => {
      root.removeEventListener('pointerdown', press)
      root.removeEventListener('pointermove', move)
      root.removeEventListener('pointerout', leave)
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', reset)
      hover.removeEventListener('change', reset)
      mobile.removeEventListener('change', reset)
      reset()
    }
  }, [])

  return rootRef
}
