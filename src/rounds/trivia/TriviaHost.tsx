import { useEffect } from 'react'
import { motion } from 'framer-motion'
import { playDrumroll } from '../../audio'
import type { Player } from '../../game/lobby'
import { useHostStore } from '../../host/hostStore'
import { strings } from '../../i18n'
import { AnswerResults } from '../../ui/AnswerResults'
import { AvatarBadge } from '../../ui/AvatarBadge'
import { HostButton } from '../../ui/HostButton'
import { HostCountdown } from '../../ui/Countdown'
import { flagUrl, preloadFlag } from '../flags/images'
import { answerCounts, hasAnswered, QUESTION_MS, type TriviaState } from './logic'
import { OPTION_STYLES, OptionShape } from './options'

export function TriviaHost({ state, players, title }: { state: TriviaState; players: Player[]; title: string }) {
  const act = useHostStore((s) => s.act)
  const question = state.questions[state.index]
  const revealed = state.stage === 'reveal'
  const isLast = state.index === state.questions.length - 1
  const connected = players.filter((p) => p.connected)
  const answeredCount = players.filter((p) => hasAnswered(state, p.id)).length

  const nextFlag = state.questions[state.index + 1]?.flag
  useEffect(() => preloadFlag(nextFlag), [nextFlag])

  // Drumroll while the reveal is pending (auto after everyone answered, or host's "Visa svar").
  const revealAt = state.revealAt
  useEffect(() => {
    if (revealAt !== null) playDrumroll(Math.max(0.3, (revealAt - Date.now()) / 1000))
  }, [revealAt])

  return (
    <main className="flex h-dvh flex-col gap-8 p-12">
      <header className="flex items-baseline justify-between text-3xl text-indigo-200">
        <span className="font-bold">{title}</span>
        <span>{strings.game.questionOf(state.index + 1, state.questions.length)}</span>
      </header>

      {question.flag ? (
        <section className="flex min-h-0 flex-1 items-center gap-12">
          <motion.img
            key={state.index}
            src={flagUrl(question.flag)}
            alt={strings.flags.flagAlt}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            className="aspect-[4/3] h-[85%] shrink-0 rounded-3xl shadow-2xl ring-8 ring-white/20"
          />
          <div className="flex h-full min-w-0 flex-1 flex-col justify-center gap-5">
            <h1 className="text-center text-5xl font-black 2xl:text-6xl">{strings.flags.which}</h1>
            <Options state={state} compact />
          </div>
        </section>
      ) : (
        <>
          <motion.h1
            key={state.index}
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-[2.5rem] bg-white px-10 py-8 text-center text-6xl leading-tight font-black text-indigo-950 shadow-2xl"
          >
            {question.question}
          </motion.h1>
          <Options state={state} />
        </>
      )}

      <footer className="flex min-h-28 items-center gap-8">
        {revealed ? (
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <AnswerResults
              players={players}
              resultOf={(id) => (hasAnswered(state, id) ? (state.answers[id] === question.correct ? 'correct' : 'wrong') : undefined)}
            />
            {question.fact && (
              <motion.p
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                className="rounded-3xl bg-white/10 px-6 py-3 text-2xl 2xl:text-3xl"
              >
                <strong>{strings.game.fact}</strong> {question.fact}
              </motion.p>
            )}
          </div>
        ) : (
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 2xl:gap-4">
            <span className="mr-2 text-3xl whitespace-nowrap text-indigo-200">
              {strings.trivia.answeredCount(answeredCount, connected.length)}
            </span>
            {players.map((p) => (
              <motion.div
                key={p.id}
                animate={hasAnswered(state, p.id) ? { opacity: 1, scale: [1, 1.25, 1] } : { opacity: 0.25, scale: 1 }}
                className={p.connected ? '' : 'grayscale'}
              >
                <AvatarBadge avatar={p.avatar} size={players.length > 10 ? 32 : 60} />
              </motion.div>
            ))}
          </div>
        )}
        {state.stage === 'question' && revealAt === null && <HostCountdown deadline={state.deadline} totalMs={QUESTION_MS} />}
        {revealed ? (
          <HostButton onClick={() => act({ type: 'trivia-next' })}>
            {isLast ? strings.trivia.toStandings : strings.trivia.next}
          </HostButton>
        ) : (
          <HostButton variant="neutral" disabled={revealAt !== null} onClick={() => act({ type: 'trivia-reveal' })}>
            {strings.trivia.reveal}
          </HostButton>
        )}
      </footer>
    </main>
  )
}

/** The answers in two columns, or in one (`compact`) next to a flag. */
function Options({ state, compact = false }: { state: TriviaState; compact?: boolean }) {
  const question = state.questions[state.index]
  const revealed = state.stage === 'reveal'
  const counts = answerCounts(state)
  const maxCount = Math.max(1, ...counts)
  return (
    <ul className={compact ? 'flex flex-col gap-3 2xl:gap-5' : 'grid flex-1 grid-cols-2 gap-6'}>
      {question.options.map((option, i) => {
        const correct = i === question.correct
        return (
          <motion.li
            key={`${state.index}-${i}`}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={
              revealed
                ? correct
                  ? { opacity: 1, scale: [1, compact ? 1.02 : 1.04, 1], transition: { scale: { repeat: Infinity, duration: 1 } } }
                  : { opacity: 0.25, scale: 0.97 }
                : { opacity: 1, scale: 1 }
            }
            transition={{ delay: revealed ? 0 : 0.1 * i }}
            className={`relative flex items-center overflow-hidden rounded-3xl shadow-xl ${compact ? 'min-h-[10vh] gap-5 px-6' : 'gap-6 px-8'} ${
              OPTION_STYLES[i].bg
            } ${OPTION_STYLES[i].text} ${revealed && correct ? 'ring-8 ring-white' : ''}`}
          >
            <OptionShape index={i} className={compact ? 'h-12 w-12 shrink-0' : 'h-16 w-16 shrink-0'} />
            <span className={`z-10 min-w-0 flex-1 font-extrabold ${compact ? 'text-4xl leading-tight break-words 2xl:text-5xl' : 'text-5xl'}`}>
              {option}
            </span>
            {revealed && correct && (
              <span aria-hidden className={`z-10 font-black ${compact ? 'text-5xl' : 'text-6xl'}`}>
                ✓
              </span>
            )}
            {revealed && compact && <span className="text-4xl font-black tabular-nums">{counts[i]}</span>}
            {revealed && !compact && (
              <div className="z-10 flex shrink-0 items-center gap-3 2xl:w-48">
                <div className="hidden h-6 flex-1 overflow-hidden rounded-full bg-black/25 2xl:block">
                  <motion.div
                    className={`h-full rounded-full ${OPTION_STYLES[i].bar}`}
                    initial={{ width: 0 }}
                    animate={{ width: `${(counts[i] / maxCount) * 100}%` }}
                    transition={{ duration: 0.8, ease: 'easeOut' }}
                  />
                </div>
                <span className="w-12 text-right text-5xl font-black">{counts[i]}</span>
              </div>
            )}
          </motion.li>
        )
      })}
    </ul>
  )
}
