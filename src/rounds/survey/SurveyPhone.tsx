import { useEffect, useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { strings } from '../../i18n'
import { usePlayerStore } from '../../player/playerStore'
import { PhoneCountdown } from '../../ui/Countdown'
import { formatPoints } from '../../ui/format'
import { MAX_ANSWER_LENGTH, type SurveyView } from './logic'

/** If a guess gets no reaction (lost during a reconnect), let the player send it again. */
const RESEND_AFTER_MS = 4_000

export function SurveyPhone({ view, watch }: { view: SurveyView; watch: ReactNode }) {
  const t = strings.phone.survey
  switch (view.kind) {
    case 'survey-watch':
      return watch
    case 'survey-wait':
      return (
        <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
          <p className="text-2xl text-indigo-200">{t.someoneAnswers(view.name)}</p>
          <p className={`rounded-3xl px-6 py-5 text-4xl font-black ${view.turnsLeft === 1 ? 'bg-yellow-300 text-amber-950' : 'bg-white/10'}`}>
            {view.turnsLeft === 1 ? t.nextUp : t.turnsLeft(view.turnsLeft)}
          </p>
          <p className="text-xl text-indigo-200">{t.thinkAhead}</p>
        </div>
      )
    case 'survey-out':
      return (
        <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
          <p className="rounded-3xl bg-rose-600 px-6 py-5 text-4xl font-black">✗ {t.out}</p>
          <p className="text-2xl text-indigo-200">{t.someoneAnswers(view.name)}</p>
          <p className="text-xl text-indigo-200">{t.outHint}</p>
        </div>
      )
    case 'survey-answer':
      return <Answer key={view.turn} view={view} />
    case 'survey-verdict':
      return (
        <motion.div
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', bounce: 0.5 }}
          className={`flex flex-1 flex-col items-center justify-center gap-4 rounded-3xl p-4 text-center ${
            view.correct ? 'bg-emerald-600' : 'bg-rose-600'
          }`}
        >
          <p className="text-5xl font-black">{view.correct ? `✓ ${t.hit}` : `✗ ${view.timedOut ? t.timedOut : t.miss}`}</p>
          {view.correct && <p className="text-4xl font-bold">{formatPoints(view.points)}</p>}
        </motion.div>
      )
  }
}

function Answer({ view }: { view: Extract<SurveyView, { kind: 'survey-answer' }> }) {
  const t = strings.phone.survey
  const send = usePlayerStore((s) => s.send)
  const [text, setText] = useState('')
  const [sent, setSent] = useState(false)

  useEffect(() => {
    if (!sent) return
    const timer = setTimeout(() => setSent(false), RESEND_AFTER_MS)
    return () => clearTimeout(timer)
  }, [sent])

  // The host turned the guess down as already said: clear the field for another try.
  useEffect(() => {
    if (view.repeats === 0) return
    setSent(false)
    setText('')
  }, [view.repeats])

  return (
    <form
      className="flex flex-1 flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!text.trim() || sent) return
        setSent(true)
        send({ type: 'survey-guess', questionIndex: view.questionIndex, turn: view.turn, text })
      }}
    >
      <p className="text-center text-3xl font-black text-yellow-300">{t.yourTurn}</p>
      <p className="rounded-3xl bg-white p-5 text-2xl font-bold text-indigo-950">{view.question}</p>
      <PhoneCountdown msLeft={view.msLeft} />
      {view.repeats > 0 && (
        <p role="alert" className="rounded-2xl bg-amber-400 px-4 py-3 text-center text-lg font-bold text-amber-950">
          {t.alreadySaid}
        </p>
      )}
      {/* readOnly, not disabled: the keyboard stays up if the guess is turned down. */}
      <input
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={MAX_ANSWER_LENGTH}
        placeholder={t.placeholder}
        aria-label={t.placeholder}
        autoComplete="off"
        enterKeyHint="send"
        readOnly={sent}
        className="rounded-2xl bg-white px-4 py-4 text-2xl font-bold text-indigo-950 placeholder:text-indigo-400"
      />
      <motion.button
        type="submit"
        whileTap={{ scale: 0.95 }}
        disabled={!text.trim() || sent}
        className="rounded-3xl bg-gradient-to-br from-emerald-600 to-green-700 py-5 text-3xl font-black shadow-xl disabled:opacity-40"
      >
        {t.submit}
      </motion.button>
    </form>
  )
}
