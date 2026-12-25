import { useEffect } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { playFlipSound, playRevealSound } from '../../audio'
import type { Player } from '../../game/lobby'
import { useHostStore } from '../../host/hostStore'
import { strings } from '../../i18n'
import { GuessStatuses, Solvers } from '../../ui/GuessRace'
import { HostButton } from '../../ui/HostButton'
import { useNow } from '../../ui/useNow'
import { flagUrl, preloadFlag } from './images'
import { COLUMNS, pointsAt, ROWS, statusOf, TILE_COUNT, type FlagsState } from './logic'

export function FlagsHost({ state, players }: { state: FlagsState; players: Player[] }) {
  const act = useHostStore((s) => s.act)
  const now = useNow(200)
  const item = state.items[state.index]
  const playing = state.stage === 'playing'
  const isLast = state.index === state.items.length - 1

  useEffect(() => {
    if (state.opened > 0 && playing) playFlipSound()
  }, [state.opened, playing])

  useEffect(() => {
    if (!playing) playRevealSound(true)
  }, [playing])

  useEffect(() => preloadFlag(state.items[state.index + 1]?.code), [state.items, state.index])

  return (
    <main className="flex h-dvh flex-col gap-6 p-12">
      <header className="flex items-baseline justify-between text-3xl text-indigo-200">
        <span className="font-bold">{strings.rounds.flags.title}</span>
        <span>{strings.game.questionOf(state.index + 1, state.items.length)}</span>
      </header>

      <motion.h1
        key={playing ? 'question' : 'answer'}
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', bounce: 0.5 }}
        className={`text-center text-7xl font-black ${playing ? '' : 'text-yellow-300'}`}
      >
        {playing ? strings.flags.which : item.country}
      </motion.h1>

      <section className="flex min-h-0 flex-1 justify-center">
        <Flag key={state.index} state={state} />
      </section>

      <footer className="flex min-h-28 items-end justify-between gap-8">
        {playing ? (
          <>
            <GuessStatuses players={players} statusOf={(id) => statusOf(state, id)} />
            <div className="flex items-center gap-8">
              <span className="text-5xl font-black whitespace-nowrap text-yellow-300 tabular-nums">{strings.letters.pointsNow(pointsAt(state, now))}</span>
              <HostButton variant="neutral" onClick={() => act({ type: 'flags-reveal' })}>
                {strings.flags.reveal}
              </HostButton>
            </div>
          </>
        ) : (
          <>
            <Solvers guesses={state.guesses} startedAt={state.startedAt} players={players} />
            <HostButton onClick={() => act({ type: 'flags-next' })}>{isLast ? strings.flags.toStandings : strings.flags.next}</HostButton>
          </>
        )}
      </footer>
    </main>
  )
}

function Flag({ state }: { state: FlagsState }) {
  const open = new Set(state.order.slice(0, state.opened))
  return (
    <div className="relative aspect-[4/3] h-full overflow-hidden rounded-3xl bg-indigo-900 shadow-2xl ring-8 ring-white/20">
      <img src={flagUrl(state.items[state.index].code)} alt={strings.flags.flagAlt} className="absolute inset-0 h-full w-full" />
      <div
        className="absolute inset-0 grid"
        style={{ gridTemplateColumns: `repeat(${COLUMNS}, 1fr)`, gridTemplateRows: `repeat(${ROWS}, 1fr)` }}
      >
        {Array.from({ length: TILE_COUNT }, (_, i) => (
          <div key={i} className="relative">
            <AnimatePresence initial={false}>
              {!open.has(i) && (
                <motion.div
                  exit={{ scale: 0, rotate: 25, opacity: 0, transition: { duration: 0.35 } }}
                  // A pixel of overlap, so nothing of the flag shows between the tiles.
                  className="absolute -inset-px border-2 border-indigo-900 bg-gradient-to-br from-indigo-400 to-indigo-600"
                />
              )}
            </AnimatePresence>
          </div>
        ))}
      </div>
    </div>
  )
}
