import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { playDrumroll } from '../../audio'
import type { Player } from '../../game/lobby'
import { useHostStore } from '../../host/hostStore'
import { strings } from '../../i18n'
import { AvatarBadge } from '../../ui/AvatarBadge'
import { HostCountdown } from '../../ui/Countdown'
import { formatKm, formatPoints } from '../../ui/format'
import { HostButton } from '../../ui/HostButton'
import { fullWindow } from './geo'
import { AnswerStar, GeoMap, type MapMarker } from './GeoMap'
import { hasGuessed, PLACE_POINTS, QUESTION_MS, rankedGuesses, type GeoImage, type GeoState } from './logic'

const PLACE_STYLES = {
  exact: 'bg-yellow-400 text-amber-950 ring-4 ring-white',
  closest: 'bg-emerald-600 text-white',
  runnerUp: 'bg-sky-700 text-white',
} as const

/** Starts downloading a photo so it shows at once when its question comes up. */
export function preloadGeoImage(image: GeoImage | undefined) {
  if (image) new Image().src = image.src
}

export function GeoHost({ state, players }: { state: GeoState; players: Player[] }) {
  const act = useHostStore((s) => s.act)
  const question = state.questions[state.index]
  const revealed = state.stage === 'reveal'
  const isLast = state.index === state.questions.length - 1
  const connected = players.filter((p) => p.connected)
  const guessedCount = players.filter((p) => hasGuessed(state, p.id)).length

  const revealAt = state.revealAt
  useEffect(() => {
    if (revealAt !== null) playDrumroll(Math.max(0.3, (revealAt - Date.now()) / 1000))
  }, [revealAt])

  useEffect(() => preloadGeoImage(state.questions[state.index + 1]?.image), [state.questions, state.index])

  return (
    <main className="flex h-dvh flex-col gap-6 p-12">
      <header className="flex items-baseline justify-between text-3xl text-indigo-200">
        <span className="font-bold">{strings.rounds.geo.title}</span>
        <span>{strings.game.questionOf(state.index + 1, state.questions.length)}</span>
      </header>

      {revealed ? (
        <Reveal state={state} players={players} />
      ) : (
        <>
          <h1 className="text-center text-6xl font-black">
            {strings.geo.where}
            {question.hint && <span className="text-indigo-200"> – {question.hint}</span>}
          </h1>
          <Photo key={state.index} image={question.image} />
        </>
      )}

      <footer className="flex min-h-28 items-center gap-8">
        {revealed && question.fact ? (
          <motion.p
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="flex-1 rounded-3xl bg-white/10 px-8 py-5 text-3xl"
          >
            <strong>{strings.game.fact}</strong> {question.fact}
          </motion.p>
        ) : revealed ? (
          <div className="flex-1" />
        ) : (
          <div className="flex flex-1 flex-wrap items-center gap-4">
            <span className="mr-2 text-3xl text-indigo-200">{strings.geo.answeredCount(guessedCount, connected.length)}</span>
            {players.map((p) => (
              <motion.div
                key={p.id}
                animate={hasGuessed(state, p.id) ? { opacity: 1, scale: [1, 1.25, 1] } : { opacity: 0.25, scale: 1 }}
                className={p.connected ? '' : 'grayscale'}
              >
                <AvatarBadge avatar={p.avatar} size={64} />
              </motion.div>
            ))}
          </div>
        )}
        {state.stage === 'question' && revealAt === null && <HostCountdown deadline={state.deadline} totalMs={QUESTION_MS} />}
        {revealed ? (
          <HostButton onClick={() => act({ type: 'geo-next' })}>{isLast ? strings.geo.toStandings : strings.geo.next}</HostButton>
        ) : (
          <HostButton variant="neutral" disabled={revealAt !== null} onClick={() => act({ type: 'geo-reveal' })}>
            {strings.geo.reveal}
          </HostButton>
        )}
      </footer>
    </main>
  )
}

function Photo({ image, compact = false }: { image: GeoImage; compact?: boolean }) {
  const [failed, setFailed] = useState(false)
  return (
    <motion.figure
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className={`relative flex min-h-0 items-center justify-center overflow-hidden rounded-[2.5rem] bg-black/40 shadow-2xl ${
        compact ? 'h-72 shrink-0' : 'flex-1'
      }`}
    >
      {failed ? (
        <p className="max-w-3xl p-10 text-center text-4xl text-indigo-100">{strings.geo.imageFailed}</p>
      ) : (
        <img src={image.src} alt={strings.geo.photoAlt} className="h-full w-full object-contain" onError={() => setFailed(true)} />
      )}
      {!failed && image.author && image.license && (
        <figcaption
          className={`absolute right-0 bottom-0 rounded-tl-2xl bg-black/70 px-4 py-1.5 text-white ${compact ? 'text-base' : 'text-xl'}`}
        >
          {strings.geo.credit(image.author, image.license)}
        </figcaption>
      )}
    </motion.figure>
  )
}

function Reveal({ state, players }: { state: GeoState; players: Player[] }) {
  const question = state.questions[state.index]
  const byId = new Map(players.map((p) => [p.id, p]))
  const ranked = rankedGuesses(state)
  // Fifteen players have to fit next to the map.
  const compact = ranked.length > 5
  // The host can zoom in (wheel, drag, double-click to reset) to compare close guesses.
  const [mapView, setMapView] = useState(() => fullWindow(question.map))

  const markers: MapMarker[] = [
    // Furthest first, so the best guesses end up on top.
    ...[...ranked].reverse().flatMap(({ playerId, guess }) => {
      const player = byId.get(playerId)
      return player ? [{ key: playerId, at: guess, node: <AvatarBadge avatar={player.avatar} size={36} /> }] : []
    }),
    { key: 'answer', at: question.answer, node: <AnswerStar size={44} /> },
  ]

  return (
    <section className="flex min-h-0 flex-1 gap-10">
      <div className="flex w-[44%] shrink-0 flex-col gap-4">
        <motion.div
          initial={{ scale: 0.3, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', bounce: 0.5 }}
          className="rounded-[2.5rem] bg-yellow-400 px-8 py-5 text-center text-amber-950 shadow-2xl"
        >
          <p className="text-3xl font-bold">★ {strings.geo.rightPlace}</p>
          <p className="text-6xl leading-tight font-black">{question.place}</p>
        </motion.div>
        {!compact && <Photo image={question.image} compact />}
        <ol className={`flex min-h-0 flex-1 flex-col overflow-y-auto ${compact ? 'gap-1.5' : 'gap-3'}`}>
          {ranked.length === 0 && <li className="text-4xl text-indigo-200">{strings.geo.noGuesses}</li>}
          {ranked.map(({ playerId, km, place }, i) => {
            const player = byId.get(playerId)
            return (
              <motion.li
                key={playerId}
                initial={{ opacity: 0, x: -60 }}
                animate={{ opacity: place ? 1 : 0.6, x: 0 }}
                transition={{ delay: 0.3 + i * 0.08 }}
                className={`flex items-center gap-4 rounded-3xl px-5 ${compact ? 'py-1' : 'py-2.5'} ${
                  place ? PLACE_STYLES[place] : 'bg-white/10'
                }`}
              >
                {player && <AvatarBadge avatar={player.avatar} size={compact ? 40 : 56} />}
                <span className={`flex-1 truncate font-bold ${compact ? 'text-2xl' : 'text-3xl'}`}>{player?.name}</span>
                <span className={`font-black tabular-nums ${compact ? 'text-2xl' : 'text-3xl'}`}>{formatKm(km)}</span>
                {place && (
                  <span className={`text-right font-bold ${compact ? 'text-xl' : 'text-2xl'}`}>
                    {strings.geo.places[place]} {formatPoints(PLACE_POINTS[place])}
                  </span>
                )}
              </motion.li>
            )
          })}
        </ol>
      </div>
      <GeoMap
        map={question.map}
        view={mapView}
        onViewChange={setMapView}
        markers={markers}
        lines={ranked.map(({ guess }) => [guess, question.answer])}
        label={strings.geo.mapLabel}
      />
    </section>
  )
}
