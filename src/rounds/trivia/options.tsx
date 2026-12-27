import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { strings } from '../../i18n'

// The four answer slots: each has a color and a shape so they can be told apart
// without reading, and by colorblind players.
// Text colors are chosen for at least 4.5:1 contrast against each background.
export const OPTION_STYLES = [
  { bg: 'bg-red-600', text: 'text-white', bar: 'bg-red-200', shape: 'triangle' },
  { bg: 'bg-blue-600', text: 'text-white', bar: 'bg-blue-200', shape: 'diamond' },
  { bg: 'bg-amber-400', text: 'text-amber-950', bar: 'bg-amber-900', shape: 'circle' },
  { bg: 'bg-green-700', text: 'text-white', bar: 'bg-green-200', shape: 'square' },
] as const

type ShapeName = (typeof OPTION_STYLES)[number]['shape']

const paths: Record<ShapeName, ReactNode> = {
  triangle: <path d="M12 3 L22 20 H2 Z" />,
  diamond: <path d="M12 2 L22 12 L12 22 L2 12 Z" />,
  circle: <circle cx="12" cy="12" r="10" />,
  square: <rect x="3" y="3" width="18" height="18" rx="1.5" />,
}

export function OptionShape({ index, className }: { index: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="currentColor">
      {paths[OPTION_STYLES[index].shape]}
    </svg>
  )
}

/** The phone's answer buttons: one colored shape per option on the big screen. */
export function OptionButtons({ questionIndex, count, onChoose }: { questionIndex: number; count: number; onChoose: (choice: number) => void }) {
  return (
    <div className="grid flex-1 grid-cols-2 gap-3">
      {OPTION_STYLES.slice(0, count).map((style, i) => (
        <motion.button
          key={`${questionIndex}-${i}`}
          aria-label={strings.trivia.optionNames[i]}
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: i * 0.05 }}
          whileTap={{ scale: 0.92 }}
          onClick={() => onChoose(i)}
          className={`flex items-center justify-center rounded-3xl shadow-lg ${style.bg} ${style.text}`}
        >
          <OptionShape index={i} className="h-20 w-20" />
        </motion.button>
      ))}
    </div>
  )
}

/** The phone after an answer, until the reveal: which option was picked, but not if it's right. */
export function OptionSent({ choice }: { choice: number }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
      <motion.div
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        className={`flex h-36 w-36 items-center justify-center rounded-3xl ${OPTION_STYLES[choice].bg} ${OPTION_STYLES[choice].text}`}
      >
        <OptionShape index={choice} className="h-20 w-20" />
      </motion.div>
      <p className="text-4xl font-black">{strings.phone.trivia.answered}</p>
      <p className="text-xl text-indigo-200">{strings.phone.trivia.waiting}</p>
    </div>
  )
}
