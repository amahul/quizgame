import { motion } from 'framer-motion'
import { strings } from '../../i18n'
import { usePlayerStore } from '../../player/playerStore'
import { PhoneCountdown } from '../../ui/Countdown'
import { formatPoints } from '../../ui/format'
import type { TriviaView } from './logic'
import { OptionButtons, OptionSent } from './options'

export function TriviaPhone({ view }: { view: TriviaView }) {
  const send = usePlayerStore((s) => s.send)

  if (view.kind === 'trivia-reveal') {
    const text =
      view.answered === null ? strings.phone.trivia.noAnswer : view.correct ? strings.phone.trivia.correct : strings.phone.trivia.wrong
    return (
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', bounce: 0.5 }}
        className={`flex flex-1 flex-col items-center justify-center gap-4 rounded-3xl text-center ${
          view.correct ? 'bg-emerald-600' : 'bg-rose-600'
        }`}
      >
        <p className="text-6xl font-black">{text}</p>
        <p className="text-4xl font-bold">{formatPoints(view.points)}</p>
      </motion.div>
    )
  }

  if (view.answered !== null) {
    return <OptionSent choice={view.answered} />
  }

  return (
    <div className="flex flex-1 flex-col gap-3">
      <PhoneCountdown msLeft={view.msLeft} />
      <OptionButtons
        questionIndex={view.questionIndex}
        count={view.optionCount}
        onChoose={(choice) => send({ type: 'trivia-answer', questionIndex: view.questionIndex, choice })}
      />
    </div>
  )
}
