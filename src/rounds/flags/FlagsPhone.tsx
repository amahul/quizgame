import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { strings } from '../../i18n'
import { usePlayerStore } from '../../player/playerStore'
import { GuessResult, GuessSent } from '../../ui/GuessRace'
import { MAX_GUESS_LENGTH, type FlagsView } from './logic'

/** If a guess gets no reaction (lost during a reconnect), let the player send it again. */
const RESEND_AFTER_MS = 4_000

export function FlagsPhone({ view }: { view: FlagsView }) {
  if (view.kind === 'flags-result') return <GuessResult status={view.status} points={view.points} answer={view.answer} />
  if (view.status !== 'open') return <GuessSent status={view.status} points={view.points} />
  return <GuessForm key={view.questionIndex} questionIndex={view.questionIndex} />
}

function GuessForm({ questionIndex }: { questionIndex: number }) {
  const send = usePlayerStore((s) => s.send)
  const [text, setText] = useState('')
  const [sent, setSent] = useState(false)
  const t = strings.phone.flags

  useEffect(() => {
    if (!sent) return
    const timer = setTimeout(() => setSent(false), RESEND_AFTER_MS)
    return () => clearTimeout(timer)
  }, [sent])

  return (
    <form
      className="flex flex-1 flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!text.trim() || sent) return
        setSent(true)
        send({ type: 'flags-guess', questionIndex, text })
      }}
    >
      <p className="text-center text-3xl font-black">{t.which}</p>
      <input
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={MAX_GUESS_LENGTH}
        placeholder={t.placeholder}
        aria-label={t.placeholder}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="send"
        disabled={sent}
        className="w-full rounded-2xl bg-white px-4 py-4 text-2xl font-bold text-indigo-950 placeholder:text-indigo-400"
      />
      <motion.button
        type="submit"
        whileTap={{ scale: 0.95 }}
        disabled={!text.trim() || sent}
        className="rounded-3xl bg-gradient-to-br from-emerald-600 to-green-700 py-5 text-3xl font-black shadow-xl disabled:opacity-40"
      >
        {t.guess}
      </motion.button>
      <p className="text-center text-lg text-indigo-200">{strings.phone.letters.oneTry}</p>
    </form>
  )
}
