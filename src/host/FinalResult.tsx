import { useEffect } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { playDrumroll, playFanfare } from '../audio'
import { DRUMROLL_MS, podium, revealTime, WINNER_DRUMROLL_MS, type PodiumPlace } from '../game/finale'
import { standings } from '../game/game'
import type { RoomState } from '../game/lobby'
import { strings } from '../i18n'
import { AvatarBadge } from '../ui/AvatarBadge'
import { formatScore } from '../ui/format'
import { HostButton } from '../ui/HostButton'
import { useHostStore } from './hostStore'

const BLOCKS: Record<number, { height: string; color: string; order: string }> = {
  1: { height: '46%', color: 'bg-yellow-400 text-amber-950', order: 'order-2' },
  2: { height: '34%', color: 'bg-slate-300 text-slate-900', order: 'order-1' },
  3: { height: '23%', color: 'bg-amber-700 text-white', order: 'order-3' },
}

/** The final result: third place, second place and the winner step up on a podium, then the rest are listed. */
export function FinalResult({ room }: { room: RoomState }) {
  const act = useHostStore((s) => s.act)
  const backToLobby = useHostStore((s) => s.backToLobby)
  const rows = standings(room.players)
  const places = podium(rows)
  const finale = room.game!.finale
  // Games saved before the ceremony existed have no finale: show everything.
  const done = finale?.done ?? true
  const revealed = done ? places.length : finale!.revealed
  const next: PodiumPlace | undefined = places[revealed]
  const winners = places.at(-1)?.players ?? []
  const rest = rows.filter((r) => r.rank > 3)
  const paused = room.game!.pausedAt != null
  const startedAt = finale?.startedAt ?? 0

  // A drumroll that ends as the next place is shown (also after a pause, which moves startedAt).
  useEffect(() => {
    if (done || paused || revealed >= places.length) return
    const seconds = (revealed === places.length - 1 ? WINNER_DRUMROLL_MS : DRUMROLL_MS) / 1000
    const wait = startedAt + revealTime(revealed + 1, places.length) - Date.now() - seconds * 1000
    const timer = setTimeout(() => playDrumroll(seconds), Math.max(0, wait))
    return () => clearTimeout(timer)
  }, [done, paused, revealed, places.length, startedAt])

  const celebrating = revealed === places.length && !done
  useEffect(() => {
    if (celebrating) playFanfare()
  }, [celebrating])

  return (
    <main className="relative flex h-dvh flex-col items-center gap-5 overflow-hidden px-12 pt-20 pb-10">
      <AnimatePresence mode="wait">
        <motion.h1
          key={next ? next.rank : 'winner'}
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.15 } }}
          transition={{ type: 'spring', bounce: 0.5 }}
          className={`max-w-full truncate text-6xl leading-tight font-black ${next ? '' : 'text-yellow-300'}`}
        >
          {next ? strings.finale.next[next.rank as 1 | 2 | 3] : `👑 ${strings.finale.winners(winners.map((p) => p.name))}`}
        </motion.h1>
      </AnimatePresence>

      <div className="flex min-h-0 w-full max-w-[110rem] flex-1 justify-center gap-12">
        <motion.section layout="position" className="flex h-full max-w-5xl flex-1 items-end justify-center gap-4">
          {places.map((place, i) => (
            <Place key={place.rank} place={place} shown={i < revealed} />
          ))}
        </motion.section>
        {done && rest.length > 0 && (
          <motion.section
            initial={{ opacity: 0, x: 80 }}
            animate={{ opacity: 1, x: 0 }}
            className="flex w-[38%] shrink-0 flex-col gap-3"
          >
            <h2 className="text-3xl font-bold text-indigo-200">{strings.finale.rest}</h2>
            {/* Focusable, so the arrow keys scroll it too. */}
            <ol tabIndex={0} aria-label={strings.finale.rest} className="flex min-h-0 flex-col gap-3 overflow-x-hidden overflow-y-auto p-1.5 pr-3">
              {rest.map(({ player, rank }, i) => (
                <motion.li
                  key={player.id}
                  initial={{ opacity: 0, x: 60 }}
                  animate={{ opacity: player.connected ? 1 : 0.6, x: 0 }}
                  transition={{ delay: 0.2 + i * 0.06 }}
                  className="flex shrink-0 items-center gap-5 rounded-3xl bg-white/10 px-6 py-3"
                >
                  <span className="w-12 text-4xl font-black text-indigo-200">{rank}</span>
                  <AvatarBadge avatar={player.avatar} size={56} />
                  <span className="flex-1 truncate text-3xl font-bold">{player.name}</span>
                  <span className="text-4xl font-black tabular-nums">{formatScore(player.score)}</span>
                </motion.li>
              ))}
            </ol>
          </motion.section>
        )}
      </div>

      {done ? (
        <HostButton onClick={backToLobby}>{strings.game.backToLobby}</HostButton>
      ) : (
        <HostButton variant="neutral" onClick={() => act({ type: 'skip' })}>
          {strings.finale.skip}
        </HostButton>
      )}
      {celebrating && <Confetti />}
    </main>
  )
}

function Place({ place, shown }: { place: PodiumPlace; shown: boolean }) {
  const { height, color, order } = BLOCKS[place.rank]
  const { players, rank } = place
  const single = players.length === 1
  return (
    <div className={`flex h-full min-w-0 flex-1 flex-col items-center justify-end ${order}`}>
      {shown && (
        <motion.div
          initial={{ y: -300, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: 'spring', bounce: 0.45, delay: 0.25 }}
          className="mb-3 flex w-full flex-col items-center gap-2"
        >
          <div className="flex flex-wrap justify-center gap-3">
            {players.map((p) => (
              <AvatarBadge key={p.id} avatar={p.avatar} size={single ? (rank === 1 ? 112 : 88) : players.length > 4 ? 44 : 64} />
            ))}
          </div>
          <p className={`max-w-full text-center font-black ${single ? 'truncate text-4xl leading-tight' : 'line-clamp-2 text-2xl'}`}>
            {players.map((p) => p.name).join(', ')}
          </p>
        </motion.div>
      )}
      <motion.div
        initial={false}
        animate={{ height: shown ? height : '0%' }}
        transition={{ type: 'spring', bounce: 0.25, duration: 0.7 }}
        className={`flex w-full shrink-0 flex-col items-center justify-center overflow-hidden rounded-t-3xl shadow-2xl ${color}`}
      >
        <span className="text-6xl leading-none font-black">{rank}</span>
        <span className="text-3xl font-bold tabular-nums">{formatScore(players[0].score)}</span>
      </motion.div>
    </div>
  )
}

const CONFETTI = ['bg-yellow-300', 'bg-fuchsia-400', 'bg-emerald-400', 'bg-sky-400', 'bg-rose-400']

function Confetti() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {Array.from({ length: 70 }, (_, i) => (
        <motion.span
          key={i}
          className={`absolute -top-6 h-5 w-3 rounded-sm ${CONFETTI[i % CONFETTI.length]}`}
          // Spread evenly but irregularly across the screen.
          style={{ left: `${(i * 61.8) % 100}%` }}
          initial={{ y: 0, rotate: 0 }}
          animate={{ y: '110vh', x: ((i * 37) % 160) - 80, rotate: 360 + ((i * 83) % 540) }}
          transition={{ duration: 2.2 + ((i * 29) % 18) / 10, delay: ((i * 17) % 14) / 10, ease: 'easeIn' }}
        />
      ))}
    </div>
  )
}
