// Shared by the rounds where everyone races to one free-text guess per question
// (Bokstavsjakt, "Gissa flaggan" and "Gissa kändisen"): who has guessed, who got it, and the phone's result.
import { motion } from 'framer-motion'
import type { Player } from '../game/lobby'
import { strings } from '../i18n'
import { AvatarBadge } from './AvatarBadge'
import { formatPoints, formatSeconds } from './format'

export type GuessStatus = 'open' | 'correct' | 'locked'

interface Guess {
  correct: boolean
  at: number
  points: number
}

/** Everyone on the big screen, ringed once they have guessed. */
export function GuessStatuses({ players, statusOf }: { players: Player[]; statusOf: (playerId: string) => GuessStatus }) {
  return (
    <ul className="flex flex-wrap gap-4">
      {players.map((p) => {
        const status = statusOf(p.id)
        return (
          <motion.li key={p.id} animate={status === 'open' ? { opacity: p.connected ? 0.6 : 0.25 } : { opacity: 1, scale: [1, 1.25, 1] }}>
            <AvatarBadge avatar={p.avatar} size={64} result={status === 'open' ? undefined : status === 'correct' ? 'correct' : 'wrong'} />
          </motion.li>
        )
      })}
    </ul>
  )
}

/** Who got it, fastest first. */
export function Solvers({ guesses, startedAt, players }: { guesses: Record<string, Guess>; startedAt: number; players: Player[] }) {
  const solvers = Object.entries(guesses)
    .filter(([, g]) => g.correct)
    .sort(([, a], [, b]) => a.at - b.at)
    .flatMap(([id, guess]) => {
      const player = players.find((p) => p.id === id)
      return player ? [{ player, guess }] : []
    })
  const locked = Object.values(guesses).filter((g) => !g.correct).length

  if (solvers.length === 0) {
    return <p className="text-4xl font-bold text-indigo-200">{strings.letters.nobodySolved}</p>
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-2xl tracking-widest text-indigo-200 uppercase">
        {strings.letters.solvedBy}
        {locked > 0 && <span className="ml-4 normal-case">· {strings.letters.lockedCount(locked)}</span>}
      </p>
      <ol className="flex flex-wrap gap-4">
        {solvers.map(({ player, guess }, i) => (
          <motion.li
            key={player.id}
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.3 + i * 0.12, type: 'spring', bounce: 0.5 }}
            className="flex items-center gap-4 rounded-2xl bg-white/10 py-2 pr-6 pl-2"
          >
            <AvatarBadge avatar={player.avatar} size={56} />
            <div>
              <p className="text-2xl font-bold">{player.name}</p>
              <p className="text-xl text-indigo-200 tabular-nums">
                {strings.letters.seconds(formatSeconds(guess.at - startedAt))} ·{' '}
                <span className="font-black text-yellow-300">{formatPoints(guess.points)}</span>
              </p>
            </div>
          </motion.li>
        ))}
      </ol>
    </div>
  )
}

/** The phone after a guess, while the question is still on. */
export function GuessSent({ status, points }: { status: 'correct' | 'locked'; points: number }) {
  return status === 'correct' ? (
    <motion.div
      initial={{ scale: 0.5 }}
      animate={{ scale: 1 }}
      transition={{ type: 'spring', bounce: 0.6 }}
      className="flex flex-1 flex-col items-center justify-center gap-2 rounded-3xl bg-emerald-600"
    >
      <p className="text-6xl font-black">{strings.phone.letters.correct}</p>
      <p className="text-4xl font-bold">{formatPoints(points)}</p>
    </motion.div>
  ) : (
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
  )
}

/** The phone once the answer is shown. */
export function GuessResult({ status, points, answer }: { status: GuessStatus; points: number; answer: string }) {
  const text =
    status === 'correct'
      ? strings.phone.letters.correct
      : status === 'locked'
        ? strings.phone.letters.wrong
        : strings.phone.letters.noGuess
  return (
    <motion.div
      initial={{ scale: 0.6, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', bounce: 0.5 }}
      className={`flex flex-1 flex-col items-center justify-center gap-4 rounded-3xl p-4 text-center ${
        status === 'correct' ? 'bg-emerald-600' : 'bg-rose-600'
      }`}
    >
      <p className="text-5xl font-black">{text}</p>
      {status === 'correct' && <p className="text-4xl font-bold">{formatPoints(points)}</p>}
      <p className="mt-4 text-lg opacity-90">{strings.phone.letters.answerWas}</p>
      <p className="text-3xl font-black">{answer}</p>
    </motion.div>
  )
}
