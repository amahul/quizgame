import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { playRevealSound } from '../../audio'
import type { Player } from '../../game/lobby'
import { useHostStore } from '../../host/hostStore'
import { strings } from '../../i18n'
import { AvatarBadge } from '../../ui/AvatarBadge'
import { HostCountdown } from '../../ui/Countdown'
import { formatPoints, formatScore } from '../../ui/format'
import { HostButton } from '../../ui/HostButton'
import { ANSWER_MS, MAX_STRIKES, pointsFor, type SurveyState } from './logic'

export function SurveyHost({ state, players }: { state: SurveyState; players: Player[] }) {
  const act = useHostStore((s) => s.act)
  const t = strings.survey
  // The miss picked on the reveal, waiting for the host to click the answer it should count as.
  const [crediting, setCrediting] = useState<number | null>(null)
  const question = state.questions[state.index]
  const isLast = state.index === state.questions.length - 1
  const revealed = state.stage === 'reveal'
  const active = players.find((p) => p.id === state.activeId)
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? ''
  // Shown as a queue: whoever is answering first, then those next in turn.
  const activeIndex = Math.max(0, players.findIndex((p) => p.id === state.activeId))
  const queue = [...players.slice(activeIndex), ...players.slice(0, activeIndex)]

  const verdict = state.stage === 'verdict' ? state.last : null
  const hit = verdict ? verdict.answerIndex !== null : null
  useEffect(() => {
    if (hit !== null) playRevealSound(hit)
  }, [hit, state.turn])
  useEffect(() => setCrediting(null), [state.index, state.stage])

  return (
    <main className="flex h-dvh flex-col gap-4 p-8">
      <header className="flex items-center justify-between text-3xl text-indigo-200">
        <span className="font-bold">{strings.rounds.survey.title}</span>
        <span>{strings.game.questionOf(state.index + 1, state.questions.length)}</span>
      </header>

      <motion.h1
        key={state.index}
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-[2rem] bg-white px-10 py-4 text-center text-5xl 2xl:py-6 2xl:text-6xl leading-tight font-black text-indigo-950 shadow-2xl"
      >
        {question.question}
      </motion.h1>

      <section className="relative min-h-0 flex-1">
        <ol
          className="grid h-full grid-flow-col grid-cols-2 gap-3 2xl:gap-4"
          style={{ gridTemplateRows: `repeat(${Math.ceil(question.answers.length / 2)}, minmax(0, 1fr))` }}
        >
          {question.answers.map((answer, i) => (
            <Tile
              key={`${state.index}-${i}`}
              rank={i + 1}
              text={answer.text}
              points={pointsFor(i)}
              finder={state.finders[i] === null ? null : nameOf(state.finders[i])}
              open={revealed || state.finders[i] !== null}
              onCredit={
                crediting !== null && state.finders[i] === null
                  ? () => {
                      act({ type: 'survey-credit', missIndex: crediting, answerIndex: i })
                      setCrediting(null)
                    }
                  : null
              }
            />
          ))}
        </ol>
        <AnimatePresence>
          {hit === false && (
            <motion.div
              aria-hidden
              className="pointer-events-none absolute inset-0 flex items-center justify-center gap-10"
              initial={{ scale: 2, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ type: 'spring', bounce: 0.5, duration: 0.5 }}
            >
              {Array.from({ length: state.strikes }, (_, i) => (
                <span
                  key={i}
                  className="flex h-56 w-56 items-center justify-center rounded-[2.5rem] border-8 border-white bg-rose-600 text-[10rem] leading-none font-black shadow-2xl"
                >
                  ✗
                </span>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      <section className="flex min-h-18 items-center justify-between gap-8">
        {revealed ? (
          <Misses state={state} nameOf={nameOf} selected={crediting} onSelect={setCrediting} />
        ) : (
          active && (
            <div className="flex min-w-0 items-center gap-5">
              <AvatarBadge avatar={active.avatar} size={72} result={hit === null ? undefined : hit ? 'correct' : 'wrong'} />
              <p className="truncate text-4xl font-black" role="status">
                {!verdict
                  ? state.repeats > 0
                    ? t.alreadySaid(active.name)
                    : t.yourTurn(active.name)
                  : verdict.text === null
                    ? t.timedOut(active.name)
                    : verdict.answerIndex !== null
                      ? `${t.said(active.name, verdict.text)} ✓ ${formatPoints(pointsFor(verdict.answerIndex))}`
                      : `${t.said(active.name, verdict.text)} ✗ ${t.miss}`}
              </p>
            </div>
          )
        )}
        <div className="flex shrink-0 items-center gap-8">
          {state.deadline !== null && <HostCountdown deadline={state.deadline} totalMs={ANSWER_MS} />}
          <Strikes count={state.strikes} />
        </div>
      </section>

      <footer className="flex items-end justify-between gap-8">
        {/* One row high: players who don't fit wrap out of sight, and come into view as their turn nears. */}
        <ul className="flex h-29 min-w-0 flex-1 flex-wrap gap-x-4 overflow-hidden">
          {queue.map((p) => {
            const isActive = !revealed && p.id === state.activeId
            return (
              <motion.li
                key={p.id}
                layout="position"
                className={`flex h-29 flex-col items-center rounded-2xl px-2 py-1 ${isActive ? 'bg-yellow-300 text-amber-950' : ''} ${
                  p.connected ? '' : 'opacity-35'
                }`}
              >
                <AvatarBadge avatar={p.avatar} size={48} />
                <span className="max-w-28 truncate text-xl leading-snug font-bold">{p.name}</span>
                <span className="text-2xl leading-tight font-black tabular-nums">{formatScore(p.score)}</span>
              </motion.li>
            )
          })}
        </ul>
        <div className="flex shrink-0 gap-5">
          {revealed ? (
            <HostButton onClick={() => act({ type: 'survey-next' })}>{isLast ? t.toStandings : t.next}</HostButton>
          ) : (
            <>
              <HostButton
                variant="neutral"
                disabled={state.stage !== 'answering'}
                onClick={() => act({ type: 'survey-pass-turn' })}
              >
                {t.passTurn}
              </HostButton>
              <HostButton variant="neutral" onClick={() => act({ type: 'survey-reveal' })}>
                {t.reveal}
              </HostButton>
            </>
          )}
        </div>
      </footer>
    </main>
  )
}

function Tile({
  rank,
  text,
  points,
  finder,
  open,
  onCredit,
}: {
  rank: number
  text: string
  points: number
  finder: string | null
  open: boolean
  onCredit: (() => void) | null
}) {
  const box = 'flex h-full w-full items-center gap-5 rounded-3xl px-7 text-left shadow-xl'
  if (!open) {
    return (
      <li className={`${box} justify-center bg-gradient-to-br from-indigo-600 to-indigo-800 ring-2 ring-white/20`}>
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-indigo-950 text-3xl 2xl:h-16 2xl:w-16 2xl:text-4xl font-black">{rank}</span>
      </li>
    )
  }
  const content = (
    <>
      <span className="min-w-0 flex-1 truncate text-3xl leading-snug font-black 2xl:text-5xl">{text}</span>
      {finder !== null && <span className="max-w-2/5 truncate text-xl leading-snug font-bold 2xl:text-3xl">✓ {finder}</span>}
      <span className="text-3xl font-black tabular-nums 2xl:text-5xl">{points}</span>
    </>
  )
  const look = finder !== null ? 'bg-yellow-400 text-amber-950' : 'bg-white/15'
  return (
    <motion.li className="min-h-0" initial={{ rotateX: 90 }} animate={{ rotateX: 0 }} transition={{ type: 'spring', bounce: 0.4 }}>
      {onCredit ? (
        <button type="button" onClick={onCredit} className={`${box} ${look} ring-4 ring-yellow-300 hover:bg-white/30`}>
          {content}
        </button>
      ) : (
        <div className={`${box} ${look}`}>{content}</div>
      )}
    </motion.li>
  )
}

function Strikes({ count }: { count: number }) {
  return (
    <div role="img" aria-label={strings.survey.strikes(count, MAX_STRIKES)} className="flex gap-3">
      {Array.from({ length: MAX_STRIKES }, (_, i) => (
        <span
          key={i}
          className={`flex h-14 w-14 items-center justify-center rounded-xl text-4xl font-black ${
            i < count ? 'bg-rose-600' : 'border-4 border-white/25'
          }`}
        >
          {i < count ? '✗' : ''}
        </span>
      ))}
    </div>
  )
}

/** On the reveal: guesses that missed. The host can pick one and click the answer it should count as. */
function Misses({
  state,
  nameOf,
  selected,
  onSelect,
}: {
  state: SurveyState
  nameOf: (id: string) => string
  selected: number | null
  onSelect: (index: number | null) => void
}) {
  const t = strings.survey
  // Nothing to correct without both a miss and an answer nobody found.
  if (state.misses.length === 0 || state.finders.every((f) => f !== null)) return <div />
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="text-2xl text-indigo-200">{selected === null ? t.creditHint : t.creditPick}</span>
      {state.misses.map((miss, i) => (
        <button
          key={`${miss.playerId}-${miss.text}`}
          type="button"
          aria-pressed={selected === i}
          onClick={() => onSelect(selected === i ? null : i)}
          className={`max-w-md truncate rounded-2xl px-5 py-2 text-2xl font-bold ${
            selected === i ? 'bg-yellow-300 text-amber-950' : 'bg-white/15 hover:bg-white/25'
          }`}
        >
          {t.said(nameOf(miss.playerId), miss.text)}
        </button>
      ))}
    </div>
  )
}
