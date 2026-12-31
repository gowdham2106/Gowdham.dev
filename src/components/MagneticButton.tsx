import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion'
import { type PointerEvent, type ReactNode, useRef, useState } from 'react'

type MagneticButtonProps = {
  children: ReactNode
  className?: string
  strength?: number
  glowIntensity?: 'strong' | 'subtle'
}

export function MagneticButton({
  children,
  className = '',
  strength = 0.36,
  glowIntensity = 'strong',
}: MagneticButtonProps) {
  const reduceMotion = useReducedMotion()
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [isHovered, setIsHovered] = useState(false)

  const targetX = useMotionValue(0)
  const targetY = useMotionValue(0)

  const springConfig = { stiffness: 260, damping: 16, mass: 0.55 }
  const x = useSpring(targetX, springConfig)
  const y = useSpring(targetY, springConfig)
  const glowX = useTransform(x, (v) => v * 1.25)
  const glowY = useTransform(y, (v) => v * 1.25)

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (reduceMotion) return
    if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return
    const el = containerRef.current
    if (!el) return

    const rect = el.getBoundingClientRect()
    const offsetX = e.clientX - (rect.left + rect.width / 2)
    const offsetY = e.clientY - (rect.top + rect.height / 2)

    targetX.set(Math.max(-18, Math.min(18, offsetX * strength)))
    targetY.set(Math.max(-14, Math.min(14, offsetY * strength)))
  }

  const handlePointerEnter = (e: PointerEvent<HTMLDivElement>) => {
    if (reduceMotion) return
    if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return
    setIsHovered(true)
  }

  const handlePointerLeave = () => {
    setIsHovered(false)
    targetX.set(0)
    targetY.set(0)
  }

  const baseOpacity = glowIntensity === 'strong' ? [0.55, 0.85, 0.55] : [0.22, 0.42, 0.22]

  return (
    <div
      data-magnetic-wrapper
      ref={containerRef}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`relative isolate inline-flex items-center justify-center p-2 -m-2 ${className}`}
    >
      {/* Glowing multi-tone aura behind the magnetic button */}
      <motion.span
        aria-hidden="true"
        style={{
          x: reduceMotion ? 0 : glowX,
          y: reduceMotion ? 0 : glowY,
          background:
            'radial-gradient(circle at 30% 45%, rgba(182, 0, 168, 0.78), rgba(118, 33, 176, 0.55) 45%, rgba(59, 130, 246, 0.5) 75%, rgba(190, 76, 0, 0.35) 100%)',
        }}
        animate={reduceMotion ? { scale: 1, opacity: 0.25 } : {
          scale: isHovered ? 1.24 : [0.96, 1.07, 0.96],
          opacity: isHovered ? (glowIntensity === 'strong' ? 0.98 : 0.75) : baseOpacity,
        }}
        transition={
          reduceMotion ? { duration: 0 } : isHovered
            ? { duration: 0.25, ease: 'easeOut' }
            : { duration: 3.2, repeat: Infinity, ease: 'easeInOut' }
        }
        className="pointer-events-none absolute inset-0 -z-10 rounded-full blur-xl"
      />

      <motion.div style={reduceMotion ? undefined : { x, y }} className="relative inline-flex">
        {children}
      </motion.div>
    </div>
  )
}
