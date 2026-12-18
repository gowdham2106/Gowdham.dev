import { AnimatePresence, motion, useMotionValueEvent, useScroll, useSpring, useTransform } from 'framer-motion'
import { useState } from 'react'

const WINDMILL_PATH =
  'M152.266 123.716h94.275c.802 0 1.459.656 1.459 1.459v121.067c0 .81-.664 1.474-1.474 1.466-67.274-.78-121.669-55.137-122.522-122.387v121.22c0 .803-.657 1.459-1.46 1.459H1.474c-.81 0-1.474-.664-1.467-1.474C.795 178.721 56 124.008 123.996 124H1.459C.657 124 0 123.344 0 122.541V1.474C0 .664.664 0 1.474.008c67.274.78 121.669 55.137 122.522 122.387V1.46c0-.803.657-1.46 1.46-1.46h121.07c.81 0 1.474.664 1.467 1.474-.679 58.224-41.486 106.801-96.055 119.367-1.686.386-1.401 2.875.336 2.875h-.008Z'

export function ScrollProgressPill() {
  const { scrollY, scrollYProgress } = useScroll()
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 26,
    restDelta: 0.001,
  })

  const windmillRotation = useTransform(smoothProgress, [0, 1], [0, 720])
  const [progress, setProgress] = useState(0)
  const [isVisible, setIsVisible] = useState(false)
  const [isScrollingUp, setIsScrollingUp] = useState(false)

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    setProgress(Math.max(0, Math.min(1, latest)))
  })

  useMotionValueEvent(scrollY, 'change', (latest) => {
    setIsVisible(latest > 40)
    const previous = scrollY.getPrevious() ?? 0
    if (Math.abs(latest - previous) < 1) return
    setIsScrollingUp(latest < previous)
  })

  const handleClick = () => {
    if (progress >= 0.92) {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } else {
      window.scrollBy({ top: window.innerHeight * 0.85, behavior: 'smooth' })
    }
  }

  const label = progress >= 0.98 ? 'Back to top' : `progress ${progress.toFixed(2)}`

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.button
          type="button"
          onClick={handleClick}
          aria-label={progress >= 0.92 ? 'Scroll back to top' : 'Scroll down'}
          initial={{ opacity: 0, y: 18, scale: 0.92 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 14, scale: 0.92 }}
          transition={{ type: 'spring', stiffness: 280, damping: 22 }}
          whileHover={{ scale: 1.03, y: -2 }}
          whileTap={{ scale: 0.97 }}
          className="clay-surface fixed bottom-4 left-4 z-40 inline-flex items-center gap-2.5 rounded-full border border-white/15 bg-[#111115]/90 px-3.5 py-2 text-[#D7E2EA] backdrop-blur-xl sm:bottom-6 sm:left-6"
        >
          <motion.svg
            style={{ rotate: windmillRotation }}
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 248 248"
            aria-hidden="true"
            className="h-5 w-5 shrink-0"
          >
            <path fill="url(#windmill-grad-a)" d={WINDMILL_PATH} />
            <path fill="url(#windmill-grad-b)" fillOpacity="0.85" d={WINDMILL_PATH} />
            <defs>
              <linearGradient
                id="windmill-grad-a"
                x1="218"
                x2="-47.283"
                y1="258"
                y2="153.706"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset=".2" stopColor="#D7E2EA" />
                <stop offset=".85" stopColor="#7621B0" />
              </linearGradient>
              <linearGradient
                id="windmill-grad-b"
                x1="-21.183"
                x2="223.712"
                y1="-7.807"
                y2="329.472"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset=".25" stopColor="#B600A8" />
                <stop offset=".85" stopColor="#BE4C00" />
              </linearGradient>
            </defs>
          </motion.svg>

          <span className="min-w-[84px] text-left text-[10px] font-medium uppercase tracking-[0.16em] text-[#D7E2EA] tabular-nums sm:min-w-[96px] sm:text-[11px]">
            {label}
          </span>

          <motion.svg
            animate={{ rotate: isScrollingUp || progress >= 0.92 ? -180 : 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 10 11"
            aria-hidden="true"
            className="h-3 w-3 shrink-0"
          >
            <path
              fill="#D7E2EA"
              d="M4.055 0v7.71l-3-3L0 5.79l4.805 4.804 4.804-4.805-1.054-1.078-3 3V0h-1.5Z"
            />
          </motion.svg>
        </motion.button>
      )}
    </AnimatePresence>
  )
}
