import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { strings } from '../i18n'

/** If a guess gets no reaction (lost during a reconnect), let the player send it again. */
const RESEND_AFTER_MS = 4_000

/** The phone's single free-text guess. Give it a `key` per question so it starts empty. */
export function GuessForm({
  heading,
  placeholder,
  maxLength,
  onGuess,
}: {
  heading: string
  placeholder: string
  maxLength: number
  onGuess: (text: string) => void
}) {
  const [text, setText] = useState('')
  const [sent, setSent] = useState(false)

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
        onGuess(text)
      }}
    >
      <p className="text-center text-3xl font-black">{heading}</p>
      <input
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-label={placeholder}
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
        {strings.phone.letters.guess}
      </motion.button>
      <p className="text-center text-lg text-indigo-200">{strings.phone.letters.oneTry}</p>
    </form>
  )
}
