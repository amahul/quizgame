import { motion } from 'framer-motion'
import { strings } from '../../i18n'
import { formatPoints } from '../../ui/format'
import type { LettersView } from './logic'
import { TileInput } from './TileInput'

export function LettersPhone({ view }: { view: LettersView }) {
  if (view.kind === 'letters-result') {
    const text =
      view.status === 'correct'
        ? strings.phone.letters.correct
        : view.status === 'locked'
          ? strings.phone.letters.wrong
          : strings.phone.letters.noGuess
    return (
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', bounce: 0.5 }}
        className={`flex flex-1 flex-col items-center justify-center gap-4 rounded-3xl p-4 text-center ${
          view.status === 'correct' ? 'bg-emerald-600' : 'bg-rose-600'
        }`}
      >
        <p className="text-5xl font-black">{text}</p>
        {view.status === 'correct' && <p className="text-4xl font-bold">{formatPoints(view.points)}</p>}
        <p className="mt-4 text-lg opacity-90">{strings.phone.letters.answerWas}</p>
        <p className="text-3xl font-black">{view.answer}</p>
      </motion.div>
    )
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="text-center">
        <p className="text-sm tracking-widest text-fuchsia-200 uppercase">{view.theme}</p>
        <p className="text-2xl font-bold">{view.prompt}</p>
      </div>
      {view.status === 'open' && (
        <TileInput key={view.questionIndex} questionIndex={view.questionIndex} board={view.board} digits={view.digits} />
      )}
      {view.status === 'correct' && (
        <motion.div
          initial={{ scale: 0.5 }}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', bounce: 0.6 }}
          className="flex flex-1 flex-col items-center justify-center gap-2 rounded-3xl bg-emerald-600"
        >
          <p className="text-6xl font-black">{strings.phone.letters.correct}</p>
          <p className="text-4xl font-bold">{formatPoints(view.points)}</p>
        </motion.div>
      )}
      {view.status === 'locked' && (
        <motion.div
          initial={{ rotate: -15, scale: 0.5 }}
          animate={{ rotate: 0, scale: 1 }}
          transition={{ type: 'spring', bounce: 0.6 }}
          className="flex flex-1 flex-col items-center justify-center gap-4 rounded-3xl bg-slate-800 p-6 text-center"
        >
          <span aria-hidden className="text-8xl">
            🔒
          </span>
          <p className="text-2xl font-bold">{strings.phone.letters.locked}</p>
        </motion.div>
      )}
    </div>
  )
}
