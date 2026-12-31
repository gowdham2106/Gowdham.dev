import { useEffect, useRef } from 'react'

type TrailPoint = {
  x: number
  y: number
  nx: number
  ny: number
  life: number
}

type SparkParticle = {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  life: number
  color: string
}

const SPARK_COLORS = ['#E879F9', '#A855F7', '#38BDF8', '#3B82F6', '#FFFFFF']

function normalizeAngleDiff(target: number, current: number): number {
  const delta = target - current
  return Math.atan2(Math.sin(delta), Math.cos(delta))
}

export function CometCursor() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return

    const hasFinePointer = window.matchMedia('(pointer: fine)').matches
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!hasFinePointer || prefersReducedMotion) return

    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    document.documentElement.classList.add('comet-cursor-active')

    let dpr = Math.min(window.devicePixelRatio || 1, 2)
    let width = window.innerWidth
    let height = window.innerHeight

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    resize()

    let targetX = width / 2
    let targetY = height / 2
    let headX = targetX
    let headY = targetY
    let angle = -Math.PI * 0.72 // Point upper-left by default like a classic cursor
    let targetAngle = angle
    let isInside = false
    let isHoveringInteractive = false
    let hoverBoost = 0
    let animationFrameId = 0

    const trail: TrailPoint[] = []
    const sparks: SparkParticle[] = []

    const isInteractiveElement = (el: EventTarget | null): boolean => {
      if (!(el instanceof Element)) return false
      return Boolean(el.closest('a, button, input, textarea, select, [role="button"]'))
    }

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return
      const dx = e.clientX - targetX
      const dy = e.clientY - targetY
      const speed = Math.hypot(dx, dy)

      if (!isInside) {
        headX = e.clientX
        headY = e.clientY
      }

      isInside = true
      targetX = e.clientX
      targetY = e.clientY
      isHoveringInteractive = isInteractiveElement(e.target)

      if (speed > 2.2) {
        targetAngle = Math.atan2(dy, dx)
      }

      if (speed > 3 && sparks.length < 48) {
        const count = speed > 18 ? 2 : 1
        for (let i = 0; i < count; i++) {
          const backX = headX - Math.cos(angle) * 14
          const backY = headY - Math.sin(angle) * 14
          sparks.push({
            x: backX + (Math.random() - 0.5) * 18,
            y: backY + (Math.random() - 0.5) * 18,
            vx: -dx * 0.04 + (Math.random() - 0.5) * 0.7,
            vy: -dy * 0.04 + (Math.random() - 0.5) * 0.7,
            size: 1.1 + Math.random() * 1.9,
            life: 1,
            color: SPARK_COLORS[Math.floor(Math.random() * SPARK_COLORS.length)],
          })
        }
      }
    }

    const onPointerLeave = () => {
      isInside = false
    }

    const onPointerDown = () => {
      for (let i = 0; i < 10; i++) {
        const burstAngle = (Math.PI * 2 * i) / 10 + Math.random() * 0.3
        const burstSpeed = 1.2 + Math.random() * 1.8
        sparks.push({
          x: headX,
          y: headY,
          vx: Math.cos(burstAngle) * burstSpeed,
          vy: Math.sin(burstAngle) * burstSpeed,
          size: 1.4 + Math.random() * 2,
          life: 1,
          color: SPARK_COLORS[i % SPARK_COLORS.length],
        })
      }
    }

    const drawRibbonStrand = (
      offsetPx: number,
      widthScale: number,
      colorFn: (ratio: number, alpha: number) => string,
      shadowColor: string,
      shadowBlur: number
    ) => {
      if (trail.length < 2) return
      const last = trail.length - 1
      const tailOffset = offsetPx * (1 - 0.65 / trail.length)
      let startX = trail[last].x + trail[last].nx * tailOffset
      let startY = trail[last].y + trail[last].ny * tailOffset
      for (let i = last; i >= 1; i--) {
        const curr = trail[i]
        const next = trail[i - 1]
        const ratio = 1 - i / trail.length // 0 tail -> 1 head
        const alpha = Math.max(0, curr.life) * ratio

        const currOffset = offsetPx * (1 - ratio * 0.65)
        const nextOffset = offsetPx * (1 - (1 - (i - 1) / trail.length) * 0.65)

        ctx.save()
        ctx.lineCap = 'round'
        ctx.strokeStyle = colorFn(ratio, alpha)
        ctx.shadowColor = shadowColor
        ctx.shadowBlur = shadowBlur * ratio
        ctx.lineWidth = Math.max(0.8, ratio * widthScale)
        ctx.beginPath()
        const controlX = curr.x + curr.nx * currOffset
        const controlY = curr.y + curr.ny * currOffset
        const nextX = next.x + next.nx * nextOffset
        const nextY = next.y + next.ny * nextOffset
        // Shared midpoints give adjacent curves the same tangent through a turn.
        const endX = i === 1 ? nextX : (controlX + nextX) / 2
        const endY = i === 1 ? nextY : (controlY + nextY) / 2
        ctx.moveTo(startX, startY)
        ctx.quadraticCurveTo(controlX, controlY, endX, endY)
        startX = endX
        startY = endY
        ctx.stroke()
        ctx.restore()
      }
    }

    const render = () => {
      ctx.clearRect(0, 0, width, height)

      headX += (targetX - headX) * 0.58
      headY += (targetY - headY) * 0.58
      angle += normalizeAngleDiff(targetAngle, angle) * 0.24
      hoverBoost += ((isHoveringInteractive ? 1 : 0) - hoverBoost) * 0.22

      const arrowSize = 18 + hoverBoost * 3.5
      // Anchor the comet tail at the flat rear edge of the triangle pointer
      const tailOriginX = headX - Math.cos(angle) * (arrowSize * 0.88)
      const tailOriginY = headY - Math.sin(angle) * (arrowSize * 0.88)
      const perpX = -Math.sin(angle)
      const perpY = Math.cos(angle)

      if (isInside) {
        trail.unshift({ x: tailOriginX, y: tailOriginY, nx: perpX, ny: perpY, life: 1 })
        if (trail.length > 30) {
          trail.pop()
        }
      }

      for (let i = trail.length - 1; i >= 0; i--) {
        trail[i].life -= 0.036
        if (trail[i].life <= 0) {
          trail.splice(i, 1)
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i]
        s.x += s.vx
        s.y += s.vy
        s.vx *= 0.96
        s.vy *= 0.96
        s.life -= 0.032
        if (s.life <= 0) {
          sparks.splice(i, 1)
        }
      }

      // 1. Deep black outer shadow ribbon for contrast on light surfaces + depth on dark
      drawRibbonStrand(
        0,
        14 + hoverBoost * 3,
        (ratio, alpha) => `rgba(10, 10, 16, ${alpha * (0.45 + ratio * 0.3)})`,
        'rgba(12, 12, 20, 0.7)',
        14
      )

      // 2. Electric blue lower silk strand
      drawRibbonStrand(
        4.2,
        7.5 + hoverBoost * 2,
        (ratio, alpha) => `rgba(37, 99, 235, ${alpha * (0.28 + ratio * 0.68)})`,
        'rgba(56, 189, 248, 0.95)',
        18
      )

      // 3. Vibrant purple-magenta upper silk strand
      drawRibbonStrand(
        -4.2,
        7.5 + hoverBoost * 2,
        (ratio, alpha) => `rgba(182, 0, 168, ${alpha * (0.28 + ratio * 0.7)})`,
        'rgba(217, 70, 239, 0.95)',
        18
      )

      // 4. Bright cyan-violet plasma core beam near the triangle base
      drawRibbonStrand(
        0,
        3.8 + hoverBoost,
        (ratio, alpha) =>
          ratio > 0.55
            ? `rgba(224, 242, 254, ${alpha * 0.9})`
            : `rgba(124, 58, 237, ${alpha * 0.65})`,
        'rgba(147, 197, 253, 0.95)',
        14
      )

      // 5. Glowing stardust sparks
      for (const s of sparks) {
        ctx.save()
        ctx.globalAlpha = Math.max(0, s.life * 0.9)
        ctx.fillStyle = s.color
        ctx.shadowColor = s.color
        ctx.shadowBlur = 10
        ctx.beginPath()
        ctx.arc(s.x, s.y, s.size * s.life, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }

      // 6. Glowing neon triangle pointer with dark obsidian fill
      if (isInside) {
        const backX = -arrowSize
        const halfBase = arrowSize * 0.54

        ctx.save()
        ctx.translate(headX, headY)
        ctx.rotate(angle)
        ctx.lineJoin = 'round'

        // Ambient purple-blue aura behind the pointer
        const aura = ctx.createRadialGradient(-arrowSize * 0.45, 0, 2, -arrowSize * 0.45, 0, arrowSize * 1.45)
        aura.addColorStop(0, 'rgba(182, 0, 168, 0.55)')
        aura.addColorStop(0.5, 'rgba(59, 130, 246, 0.32)')
        aura.addColorStop(1, 'rgba(12, 12, 16, 0)')
        ctx.fillStyle = aura
        ctx.beginPath()
        ctx.arc(-arrowSize * 0.45, 0, arrowSize * 1.45, 0, Math.PI * 2)
        ctx.fill()

        // Triangle path (tip at 0,0 hotspot)
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.lineTo(backX, -halfBase)
        ctx.lineTo(backX * 0.86, 0)
        ctx.lineTo(backX, halfBase)
        ctx.closePath()

        // Deep black interior fill
        const innerGrad = ctx.createLinearGradient(0, 0, backX, 0)
        innerGrad.addColorStop(0, '#140c24')
        innerGrad.addColorStop(1, '#09090f')
        ctx.fillStyle = innerGrad
        ctx.fill()

        // Outer neon purple-blue glow stroke
        const borderGrad = ctx.createLinearGradient(backX, -halfBase, backX, halfBase)
        borderGrad.addColorStop(0, '#E879F9')
        borderGrad.addColorStop(0.5, '#FFFFFF')
        borderGrad.addColorStop(1, '#38BDF8')

        ctx.shadowColor = isHoveringInteractive ? '#38BDF8' : '#C084FC'
        ctx.shadowBlur = 16 + hoverBoost * 6
        ctx.strokeStyle = borderGrad
        ctx.lineWidth = 2.4
        ctx.stroke()

        // Crisp inner white highlight edge
        ctx.shadowBlur = 6
        ctx.shadowColor = '#FFFFFF'
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)'
        ctx.lineWidth = 1
        ctx.stroke()

        ctx.restore()
      }

      animationFrameId = window.requestAnimationFrame(render)
    }

    window.addEventListener('resize', resize)
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('pointerdown', onPointerDown, { passive: true })
    document.addEventListener('mouseleave', onPointerLeave)

    animationFrameId = window.requestAnimationFrame(render)

    return () => {
      document.documentElement.classList.remove('comet-cursor-active')
      window.cancelAnimationFrame(animationFrameId)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('mouseleave', onPointerLeave)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[70]"
    />
  )
}
