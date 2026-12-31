import {
  AnimatePresence,
  motion,
  useAnimationFrame,
  useMotionValue,
  useMotionValueEvent,
  useScroll,
  useSpring,
  useTransform,
  useVelocity,
} from 'framer-motion'
import { useRef, useState } from 'react'

const FLOWER_PATH =
  'M152.266 123.716h94.275c.802 0 1.459.656 1.459 1.459v121.067c0 .81-.664 1.474-1.474 1.466-67.274-.78-121.669-55.137-122.522-122.387v121.22c0 .803-.657 1.459-1.46 1.459H1.474c-.81 0-1.474-.664-1.467-1.474C.795 178.721 56 124.008 123.996 124H1.459C.657 124 0 123.344 0 122.541V1.474C0 .664.664 0 1.474.008c67.274.78 121.669 55.137 122.522 122.387V1.46c0-.803.657-1.46 1.46-1.46h121.07c.81 0 1.474.664 1.467 1.474-.679 58.224-41.486 106.801-96.055 119.367-1.686.386-1.401 2.875.336 2.875h-.008Z'

export function ScrollProgressPill() {
  const { scrollY, scrollYProgress } = useScroll()
  const scrollVelocity = useVelocity(scrollY)
  const smoothVelocity = useSpring(scrollVelocity, {
    stiffness: 140,
    damping: 22,
    mass: 0.6,
  })

  const rotation = useMotionValue(0)
  const tiltX = useTransform(smoothVelocity, [-2400, 0, 2400], [22, 0, -22])
  const tiltY = useTransform(smoothVelocity, [-2400, 0, 2400], [-18, 0, 18])

  // "Start" text: drops from top of page down to the flower, pausing wherever scroll stops
  const startY = useTransform(scrollYProgress, [0.005, 0.16, 0.24], ['-68vh', '0vh', '3vh'])
  const startOpacity = useTransform(scrollYProgress, [0.005, 0.03, 0.17, 0.24], [0, 1, 1, 0])

  // "End" text: rises smoothly from down to up as you reach the end of the page
  const endY = useTransform(scrollYProgress, [0.82, 0.97], ['6vh', '0vh'])
  const endOpacity = useTransform(scrollYProgress, [0.82, 0.93, 1], [0, 0.92, 1])

  const [isVisible, setIsVisible] = useState(false)
  const [atEnd, setAtEnd] = useState(false)
  const velocityRef = useRef(0)

  useMotionValueEvent(smoothVelocity, 'change', (latest) => {
    velocityRef.current = latest
  })

  useMotionValueEvent(scrollY, 'change', (latest) => {
    setIsVisible(latest > 18)
  })

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    setAtEnd(latest >= 0.85)
  })

  // Rotate continuously proportional to scrolling speed (clockwise down, counter-clockwise up)
  useAnimationFrame((_, delta) => {
    const speed = velocityRef.current
    if (Math.abs(speed) < 0.5) return
    const degreesPerSecond = Math.max(-900, Math.min(900, speed * 0.32))
    rotation.set(rotation.get() + (degreesPerSecond * delta) / 1000)
  })

  const handleClick = () => {
    if (atEnd) {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } else {
      window.scrollBy({ top: window.innerHeight * 0.85, behavior: 'smooth' })
    }
  }

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.button
          type="button"
          onClick={handleClick}
          aria-label={atEnd ? 'Scroll back to top' : 'Scroll down'}
          initial={{ opacity: 0, scale: 0.85, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.85, y: 12 }}
          transition={{ type: 'spring', stiffness: 260, damping: 22 }}
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.94 }}
          className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-4 z-40 inline-flex items-center gap-3 bg-transparent p-0 text-[#D7E2EA] focus:outline-none sm:bottom-7 sm:left-7"
          style={{ perspective: 360 }}
        >
          {/* 3D Flower Shape without any background box */}
          <motion.div
            style={{
              rotate: rotation,
              rotateX: tiltX,
              rotateY: tiltY,
              transformStyle: 'preserve-3d',
            }}
            className="relative h-10 w-10 shrink-0 drop-shadow-[0_10px_18px_rgba(128,110,255,0.45)] sm:h-11 sm:w-11"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 248 248"
              aria-hidden="true"
              className="h-full w-full"
            >
              <path fill="url(#flower-grad-base)" d={FLOWER_PATH} />
              <path
                fill="url(#flower-grad-overlay)"
                fillOpacity="0.88"
                d={FLOWER_PATH}
              />
              <path
                fill="url(#flower-3d-specular)"
                d={FLOWER_PATH}
                style={{ mixBlendMode: 'screen' }}
              />
              <path
                d={FLOWER_PATH}
                stroke="rgba(255, 255, 255, 0.35)"
                strokeWidth="2.2"
              />
              <defs>
                <linearGradient
                  id="flower-grad-base"
                  x1="218"
                  x2="-47.283"
                  y1="258"
                  y2="153.706"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset=".24" stopColor="#FFD3FD" />
                  <stop offset=".84" stopColor="#806EFF" />
                </linearGradient>
                <linearGradient
                  id="flower-grad-overlay"
                  x1="-21.183"
                  x2="223.712"
                  y1="-7.807"
                  y2="329.472"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset=".25" stopColor="#FEC5FB" />
                  <stop offset=".85" stopColor="#00BAE2" />
                </linearGradient>
                <radialGradient
                  id="flower-3d-specular"
                  cx="32%"
                  cy="28%"
                  r="65%"
                >
                  <stop offset="0%" stopColor="rgba(255,255,255,0.65)" />
                  <stop offset="48%" stopColor="rgba(182,0,168,0.18)" />
                  <stop offset="100%" stopColor="rgba(12,12,16,0)" />
                </radialGradient>
              </defs>
            </svg>
          </motion.div>

          {/* Start / End word slot: Start drops from top & pauses when scroll stops; End rises from below */}
          <div className="pointer-events-none relative hidden h-6 w-14 text-left sm:block">
            <motion.span
              style={{ y: startY, opacity: startOpacity }}
              className="absolute inset-0 flex items-center text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D7E2EA] drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)]"
            >
              Start
            </motion.span>
            <motion.span
              style={{ y: endY, opacity: endOpacity }}
              className="absolute inset-0 flex items-center text-[11px] font-semibold uppercase tracking-[0.2em] text-[#E879F9] drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)]"
            >
              End
            </motion.span>
          </div>
        </motion.button>
      )}
    </AnimatePresence>
  )
}
