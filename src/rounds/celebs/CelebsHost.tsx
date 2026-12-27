import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { playRevealSound } from '../../audio'
import type { Player } from '../../game/lobby'
import { useHostStore } from '../../host/hostStore'
import { strings } from '../../i18n'
import { HostCountdown } from '../../ui/Countdown'
import { GuessStatuses, Solvers } from '../../ui/GuessRace'
import { HostButton } from '../../ui/HostButton'
import { useNow } from '../../ui/useNow'
import { columnsAt, pointsAt, QUESTION_MS, statusOf, type CelebItem, type CelebsState } from './logic'

/** How the photo is cropped to its 4:5 frame: centered sideways, a bit up where the face is. */
const CROP_Y = 0.2

/**
 * Draws the photo with only `columns` pixels across. It is halved again and again on the way
 * down, so every pixel is the average color of its area in all browsers.
 */
function drawPixelated(canvas: HTMLCanvasElement, img: HTMLImageElement, columns: number) {
  const rows = Math.round(columns * 1.25)
  const width = Math.min(img.naturalWidth, img.naturalHeight * 0.8)
  const height = width * 1.25
  let source: CanvasImageSource = img
  let crop = [(img.naturalWidth - width) / 2, (img.naturalHeight - height) * CROP_Y, width, height] as const
  for (let halvings = Math.max(0, Math.floor(Math.log2(width / columns))); halvings >= 0; halvings--) {
    const target = halvings === 0 ? canvas : document.createElement('canvas')
    target.width = columns * 2 ** halvings
    target.height = rows * 2 ** halvings
    const context = target.getContext('2d')
    if (!context) return
    context.imageSmoothingQuality = 'high'
    context.drawImage(source, ...crop, 0, 0, target.width, target.height)
    source = target
    crop = [0, 0, target.width, target.height]
  }
}

/** Starts downloading a photo so it shows at once when its question comes up. */
export function preloadCeleb(item: CelebItem | undefined) {
  if (item) new Image().src = item.image.src
}

export function CelebsHost({ state, players }: { state: CelebsState; players: Player[] }) {
  const act = useHostStore((s) => s.act)
  const now = useNow(200)
  const item = state.items[state.index]
  const playing = state.stage === 'playing'
  const isLast = state.index === state.items.length - 1

  useEffect(() => {
    if (!playing) playRevealSound(true)
  }, [playing])

  useEffect(() => preloadCeleb(state.items[state.index + 1]), [state.items, state.index])

  return (
    <main className="flex h-dvh flex-col gap-6 p-12">
      <header className="flex items-baseline justify-between text-3xl text-indigo-200">
        <span className="font-bold">{strings.rounds.celebs.title}</span>
        <span>{strings.game.questionOf(state.index + 1, state.items.length)}</span>
      </header>

      <section className="flex min-h-0 flex-1 items-center justify-center gap-16">
        <Photo key={state.index} state={state} />
        <motion.div
          key={playing ? 'question' : 'answer'}
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', bounce: 0.5 }}
          className="flex w-[42%] flex-col items-start gap-6"
        >
          <span className="rounded-full bg-fuchsia-500/30 px-6 py-2 text-2xl font-bold tracking-widest text-fuchsia-100 uppercase">
            {item.category}
          </span>
          <h1 className={`max-w-full text-7xl leading-tight font-black break-words ${playing ? '' : 'text-yellow-300'}`}>
            {playing ? strings.celebs.who : item.name}
          </h1>
          {playing && (
            <p className="text-5xl font-black text-yellow-300 tabular-nums">{strings.letters.pointsNow(pointsAt(state, now))}</p>
          )}
          {playing && <HostCountdown deadline={state.startedAt + QUESTION_MS} totalMs={QUESTION_MS} />}
        </motion.div>
      </section>

      <footer className="flex min-h-28 items-end justify-between gap-8">
        {playing ? (
          <>
            <GuessStatuses players={players} statusOf={(id) => statusOf(state, id)} />
            <HostButton variant="neutral" onClick={() => act({ type: 'celebs-reveal' })}>
              {strings.celebs.reveal}
            </HostButton>
          </>
        ) : (
          <>
            <Solvers guesses={state.guesses} startedAt={state.startedAt} players={players} />
            <HostButton onClick={() => act({ type: 'celebs-next' })}>{isLast ? strings.celebs.toStandings : strings.celebs.next}</HostButton>
          </>
        )}
      </footer>
    </main>
  )
}

function Photo({ state }: { state: CelebsState }) {
  const [failed, setFailed] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const img = useRef<HTMLImageElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const columns = columnsAt(state.step)
  const { image } = state.items[state.index]
  const revealed = state.stage === 'reveal'

  useEffect(() => {
    if (loaded && columns !== null && img.current && canvas.current) drawPixelated(canvas.current, img.current, columns)
  }, [loaded, columns])

  return (
    <figure className="relative aspect-[4/5] h-full shrink-0 overflow-hidden rounded-3xl bg-indigo-900 shadow-2xl ring-8 ring-white/20">
      {failed ? (
        <p className="flex h-full items-center p-8 text-center text-3xl text-indigo-100">{strings.geo.imageFailed}</p>
      ) : (
        <>
          {/* Hidden until it is sharp: until then only the pixelated canvas shows. */}
          <img
            ref={img}
            src={image.src}
            alt={strings.celebs.photoAlt}
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
            className={`h-full w-full object-cover ${columns === null ? '' : 'invisible'}`}
            style={{ objectPosition: `50% ${CROP_Y * 100}%` }}
          />
          {columns !== null && (
            <canvas ref={canvas} aria-hidden className="absolute inset-0 h-full w-full [image-rendering:pixelated]" />
          )}
        </>
      )}
      {revealed && !failed && image.author && image.license && (
        <figcaption className="absolute right-0 bottom-0 max-w-full truncate rounded-tl-2xl bg-black/70 px-4 py-1.5 text-base text-white">
          {strings.geo.credit(image.author, image.license)}
        </figcaption>
      )}
    </figure>
  )
}
