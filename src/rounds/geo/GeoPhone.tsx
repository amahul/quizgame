import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { strings } from '../../i18n'
import { usePlayerStore } from '../../player/playerStore'
import { PhoneCountdown } from '../../ui/Countdown'
import { formatKm, formatPoints } from '../../ui/format'
import { fullWindow, MAPS, project, zoomWindow, type LatLng } from './geo'
import { AnswerStar, GeoMap, Pin, type MapMarker } from './GeoMap'
import type { GeoView } from './logic'

/** If a guess gets no reaction (lost during a reconnect), let the player send it again. */
const RESEND_AFTER_MS = 4_000
/** How much one press on − or + zooms. */
const ZOOM_STEP = 2

const PLACE_BG = { exact: 'bg-yellow-400 text-amber-950', closest: 'bg-emerald-600', runnerUp: 'bg-sky-700' } as const

const pinMarker = (at: LatLng, size = 40): MapMarker => ({ key: 'me', at, node: <Pin size={size} />, anchor: 'bottom' })

export function GeoPhone({ view }: { view: GeoView }) {
  const t = strings.phone.geo

  if (view.kind === 'geo-result') {
    const text = view.guessed === null ? t.noGuess : view.rank ? t.places[view.rank] : t.noPlace
    return (
      <div className="flex flex-1 flex-col gap-3">
        <motion.div
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', bounce: 0.5 }}
          className={`flex flex-col items-center gap-1 rounded-3xl p-4 text-center ${view.rank ? PLACE_BG[view.rank] : 'bg-white/10'}`}
        >
          <p className="text-4xl font-black">{text}</p>
          <p className="text-3xl font-bold">{formatPoints(view.points)}</p>
          <p className="text-lg">
            ★ {t.rightPlace}: <strong>{view.place}</strong>
          </p>
          {view.distanceKm !== null && <p className="text-lg">{t.off(formatKm(view.distanceKm))}</p>}
        </motion.div>
        <GeoMap
          map={view.map}
          markers={[
            ...(view.guessed ? [pinMarker(view.guessed, 28)] : []),
            { key: 'answer', at: view.answer, node: <AnswerStar size={22} /> },
          ]}
          lines={view.guessed ? [[view.guessed, view.answer]] : []}
          label={t.rightPlace}
          className="min-h-64"
        />
      </div>
    )
  }

  if (view.guessed !== null) {
    return (
      <div className="flex flex-1 flex-col gap-3">
        <motion.p initial={{ scale: 0 }} animate={{ scale: 1 }} className="text-center text-3xl font-black">
          {t.sent}
        </motion.p>
        <p className="text-center text-xl text-indigo-200">{t.waiting}</p>
        <GeoMap map={view.map} markers={[pinMarker(view.guessed)]} label={t.sent} className="min-h-64" />
      </div>
    )
  }

  return <PinForm key={view.questionIndex} view={view} />
}

function PinForm({ view }: { view: Extract<GeoView, { kind: 'geo-question' }> }) {
  const send = usePlayerStore((s) => s.send)
  const [pin, setPin] = useState<LatLng | null>(null)
  const [mapView, setMapView] = useState(() => fullWindow(view.map))
  // The pin before the current touch began, to put back if the touch turns into a pinch.
  const beforeTouch = useRef<LatLng | null>(null)
  const [sent, setSent] = useState(false)
  const t = strings.phone.geo
  const full = fullWindow(view.map)

  useEffect(() => {
    if (!sent) return
    const timer = setTimeout(() => setSent(false), RESEND_AFTER_MS)
    return () => clearTimeout(timer)
  }, [sent])

  /** Button zoom: around the pin if it's in view, otherwise around the middle. */
  const zoomBy = (factor: number) => {
    const p = pin && project(view.map, pin)
    const inView = p && p.x >= mapView.x && p.x <= mapView.x + mapView.width && p.y >= mapView.y && p.y <= mapView.y + mapView.height
    const around = inView ? p : { x: mapView.x + mapView.width / 2, y: mapView.y + mapView.height / 2 }
    setMapView(zoomWindow(view.map, mapView, factor, around))
  }

  return (
    // Scrolls but doesn't pinch: a zoomed-in page around a map that takes every touch is a trap.
    <div className="flex flex-1 touch-pan-y flex-col gap-3">
      <PhoneCountdown msLeft={view.msLeft} />
      <p className="text-center text-2xl font-black">
        {t.where}
        {view.hint && <span className="text-indigo-200"> – {view.hint}</span>}
      </p>
      {!pin && <p className="text-center text-lg text-indigo-200">{t.tapHint}</p>}
      <GeoMap
        map={view.map}
        view={mapView}
        onViewChange={setMapView}
        markers={pin ? [pinMarker(pin)] : []}
        onPick={
          sent
            ? undefined
            : (at, start) => {
                if (start) beforeTouch.current = pin
                setPin(at)
              }
        }
        onPickCancel={() => setPin(beforeTouch.current)}
        label={t.mapLabel}
        className="min-h-72"
      />
      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => zoomBy(1 / ZOOM_STEP)}
          disabled={mapView.width >= full.width - 0.5}
          aria-label={t.zoomOut}
          className="h-16 w-16 shrink-0 rounded-2xl bg-white/15 text-4xl font-black disabled:opacity-30"
        >
          −
        </button>
        <motion.button
          type="button"
          whileTap={{ scale: 0.95 }}
          disabled={!pin || sent}
          onClick={() => {
            if (!pin || sent) return
            setSent(true)
            send({ type: 'geo-guess', questionIndex: view.questionIndex, guess: pin })
          }}
          className="flex-1 rounded-2xl bg-gradient-to-br from-emerald-600 to-green-700 text-2xl font-black shadow-xl disabled:opacity-40"
        >
          {t.lock}
        </motion.button>
        <button
          type="button"
          onClick={() => zoomBy(ZOOM_STEP)}
          disabled={mapView.width <= (full.width / MAPS[view.map].maxZoom) * 1.01}
          aria-label={t.zoomIn}
          className="h-16 w-16 shrink-0 rounded-2xl bg-white/15 text-4xl font-black disabled:opacity-30"
        >
          +
        </button>
      </div>
    </div>
  )
}
