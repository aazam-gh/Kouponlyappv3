import { useEffect, type RefObject } from 'react'

export function useLifestyleMotion(rootRef: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const root = rootRef.current
    if (!root || typeof window.matchMedia !== 'function') return

    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)')
    let observer: IntersectionObserver | undefined
    let frame = 0
    let pointerLayer: HTMLElement | null = null

    function resetPointer() {
      cancelAnimationFrame(frame)
      frame = 0
      pointerLayer?.style.removeProperty('--motion-pointer-x')
      pointerLayer?.style.removeProperty('--motion-pointer-y')
      pointerLayer = null
    }

    function movePointer(event: PointerEvent) {
      if (event.pointerType !== 'mouse' || !finePointer.matches) return
      const target = event.target
      const layer =
        target instanceof Element
          ? target.closest<HTMLElement>('[data-motion-pointer], [data-motion-magnetic]')
          : null

      if (layer !== pointerLayer) resetPointer()
      if (!layer || frame) return

      pointerLayer = layer
      const { clientX, clientY } = event
      frame = requestAnimationFrame(() => {
        frame = 0
        const { x, y, width, height } = layer.getBoundingClientRect()
        if (!width || !height) return

        const range = layer.hasAttribute('data-motion-magnetic') ? 3 : 7
        const offset = (position: number, start: number, size: number) =>
          Math.max(-1, Math.min(1, ((position - start) / size) * 2 - 1)) * range

        layer.style.setProperty('--motion-pointer-x', `${offset(clientX, x, width)}px`)
        layer.style.setProperty('--motion-pointer-y', `${offset(clientY, y, height)}px`)
      })
    }

    function leavePointer(event: PointerEvent) {
      if (
        !(event.relatedTarget instanceof Node) ||
        !pointerLayer?.contains(event.relatedTarget)
      ) {
        resetPointer()
      }
    }

    function stopMotion() {
      observer?.disconnect()
      delete root?.dataset.motionReady
      root?.querySelectorAll('[data-motion-in-view]').forEach((element) => {
        element.removeAttribute('data-motion-in-view')
      })
      root?.removeEventListener('pointermove', movePointer)
      root?.removeEventListener('pointerout', leavePointer)
      resetPointer()
    }

    function syncPreference() {
      stopMotion()
      if (preference.matches || !root) return

      root.addEventListener('pointermove', movePointer, { passive: true })
      root.addEventListener('pointerout', leavePointer, { passive: true })
      if (typeof IntersectionObserver !== 'function') return

      root.dataset.motionReady = ''
      observer = new IntersectionObserver(
        (entries) => {
          for (const { target, isIntersecting } of entries) {
            if (target.hasAttribute('data-motion-loop')) {
              target.toggleAttribute('data-motion-in-view', isIntersecting)
            } else if (isIntersecting) {
              target.setAttribute('data-motion-revealed', '')
              observer?.unobserve(target)
            }
          }
        },
        { threshold: 0.08 },
      )

      root
        .querySelectorAll('[data-motion]:not([data-motion-revealed]), [data-motion-loop]')
        .forEach((element) => observer?.observe(element))
    }

    syncPreference()
    preference.addEventListener('change', syncPreference)
    return () => {
      stopMotion()
      preference.removeEventListener('change', syncPreference)
    }
  }, [rootRef])
}
