import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { fullWindow, mapSize, project, unproject, windowAround, zoomWindow, type LatLng, type MapId, type MapWindow, type Point } from './geo'
import { MAP_SHAPES } from './mapData'
import { parseRings, traceRings, type Ring } from './shapes'

export interface MapMarker {
  key: string
  at: LatLng
  node: ReactNode
  /** Where the marker sits on its point: centred (avatars) or standing on it (pins). */
  anchor?: 'center' | 'bottom'
}

/** Mouse-wheel zoom per notch. */
const WHEEL_ZOOM = 1.25

/** Sharp enough, and a quarter of the work of 3 or 4 pixels per CSS pixel. */
const MAX_PIXEL_RATIO = 2
/** Redraws closer together than this are a gesture: drawn coarser, then sharp once it rests this long. */
const REST_MS = 180

const parsed = new Map<MapId, Record<'focus' | 'others' | 'lakes', Ring[]>>()

function ringsOf(map: MapId) {
  let rings = parsed.get(map)
  if (!rings) {
    const { focus, others, lakes, unit } = MAP_SHAPES[map]
    rings = { focus: parseRings(focus, unit), others: parseRings(others, unit), lakes: parseRings(lakes, unit) }
    parsed.set(map, rings)
  }
  return rings
}

const SEA = '#1e3a8a'

/** Land, borders and lakes, drawn on a canvas (see shapes.ts). */
function MapCanvas({ map, win, width, height }: { map: MapId; win: MapWindow; width: number; height: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const drawnAt = useRef(-Infinity)
  const { x, y, width: winWidth, height: winHeight } = win

  useLayoutEffect(() => {
    const moving = performance.now() - drawnAt.current < REST_MS
    drawnAt.current = performance.now()
    draw(moving ? 1 : MAX_PIXEL_RATIO)
    if (!moving) return
    const timer = setTimeout(() => draw(MAX_PIXEL_RATIO), REST_MS)
    return () => clearTimeout(timer)
  }, [map, x, y, winWidth, winHeight, width, height])

  const draw = (maxRatio: number) => {
    const canvas = ref.current
    // Drawn by the CPU: thousands of short lines are what a weak phone's GPU is worst at.
    const ctx = canvas?.getContext('2d', { alpha: false, willReadFrequently: true })
    if (!canvas || !ctx || width === 0) return
    const ratio = Math.min(window.devicePixelRatio || 1, maxRatio)
    const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)]
    if (canvas.width !== w) canvas.width = w
    if (canvas.height !== h) canvas.height = h
    ctx.fillStyle = SEA
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#1e1b4b'
    ctx.lineJoin = 'round'
    const { focus, others, lakes } = ringsOf(map)
    for (const [rings, fill, line] of [[others, '#a5b4fc', 1], [focus, '#eef2ff', 1.5], [lakes, SEA, 0.5]] as const) {
      ctx.beginPath()
      traceRings(ctx, rings, { x, y, width: winWidth, height: winHeight }, w / winWidth)
      ctx.fillStyle = fill
      ctx.lineWidth = line * ratio
      ctx.fill()
      ctx.stroke()
    }
  }

  return <canvas ref={ref} aria-hidden data-window={[x, y, winWidth, winHeight].join(' ')} className="absolute inset-0 h-full w-full" />
}

/** The largest box with the given aspect ratio that fits in the element. */
function useFittedBox(ratio: number) {
  const ref = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => {
      const { width, height } = el.getBoundingClientRect()
      const fitted = width / height > ratio ? { width: height * ratio, height } : { width, height: width / ratio }
      setBox((old) => (Math.abs(old.width - fitted.width) < 0.5 && Math.abs(old.height - fitted.height) < 0.5 ? old : fitted))
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [ratio])
  return [ref, box] as const
}

/** A two-finger gesture in progress: the map point under the fingers' midpoint and their spread. */
interface Pinch {
  anchor: Point
  spread: number
  width: number
}

/**
 * A map of Sweden, Europe or the world that fills its parent (keeping its proportions), with
 * HTML markers and lines on top. With `onPick` it is interactive: one finger (or
 * the mouse) places and drags the pin, two fingers pinch to zoom and drag to pan
 * (reported through `onViewChange`), and the mouse wheel zooms. With only
 * `onViewChange` it is a viewer: drag pans, pinch and wheel zoom, double-click
 * shows the whole map again. The empty space around the map takes gestures too: the
 * world map is low, so one of two pinching fingers easily lands beside it.
 */
export function GeoMap({
  map,
  view: win = fullWindow(map),
  onViewChange,
  markers = [],
  lines = [],
  onPick,
  onPickCancel,
  label,
  className = '',
}: {
  map: MapId
  view?: MapWindow
  onViewChange?: (view: MapWindow) => void
  markers?: MapMarker[]
  lines?: [LatLng, LatLng][]
  /** `start` is true for the first point of a touch, so a cancelled touch can be undone. */
  onPick?: (at: LatLng, start: boolean) => void
  /** A second finger landed: the one-finger pick that just started was really a pinch. */
  onPickCancel?: () => void
  label: string
  className?: string
}) {
  // Every window has the map's proportions, so the box only depends on the map.
  const full = mapSize(map)
  const [ref, box] = useFittedBox(full.width / full.height)
  const boxRef = useRef<HTMLDivElement>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<Pinch | null>(null)
  // Once two fingers have been down, lifting one must not drop the pin somewhere.
  const pinched = useRef(false)
  // Moves are handled once per frame, and only the latest one: a slow phone skips ahead
  // instead of falling further and further behind the fingers.
  const pendingMove = useRef<(() => void) | null>(null)
  const frame = useRef(0)
  useEffect(() => () => cancelAnimationFrame(frame.current), [])
  const runMove = () => {
    cancelAnimationFrame(frame.current)
    frame.current = 0
    const move = pendingMove.current
    pendingMove.current = null
    move?.()
  }

  /** Where a screen position is, as a fraction of the box (0–1 each way). */
  const fraction = (x: number, y: number): Point => {
    const rect = boxRef.current!.getBoundingClientRect()
    return { x: (x - rect.left) / rect.width, y: (y - rect.top) / rect.height }
  }
  const toMap = (f: Point): Point => ({ x: win.x + f.x * win.width, y: win.y + f.y * win.height })

  /** The place at a fraction, kept on the map if the finger slides off its edge. */
  const placeAt = (f: Point): LatLng => {
    const clamp = (v: number) => Math.min(0.9999, Math.max(0, v))
    return unproject(map, toMap({ x: clamp(f.x), y: clamp(f.y) }))
  }

  const twoFingers = () => {
    const [a, b] = [...pointers.current.values()]
    const mid = fraction((a.x + b.x) / 2, (a.y + b.y) / 2)
    return { mid, spread: Math.hypot(a.x - b.x, a.y - b.y) || 1 }
  }

  const percent = (at: LatLng) => {
    const p = project(map, at)
    return { left: `${((p.x - win.x) / win.width) * 100}%`, top: `${((p.y - win.y) / win.height) * 100}%` }
  }

  // Without onPick but with onViewChange the map only pans (drag) and zooms.
  const interactive = Boolean(onPick || onViewChange)

  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    if (!interactive) return
    // The first finger of a touch: any other still listed was lifted without the browser telling us.
    if (e.isPrimary) {
      pointers.current.clear()
      pinch.current = null
    }
    runMove()
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // Already lifted. Without capture the map still works, as long as the finger stays on it.
    }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 1) {
      const at = fraction(e.clientX, e.clientY)
      const beside = at.x < 0 || at.x > 1 || at.y < 0 || at.y > 1
      // Beside the map a finger places nothing, but it can be half of a pinch.
      pinched.current = beside
      if (beside) return
      if (onPick) onPick(placeAt(at), true)
      // Pan: keep the grabbed spot under the pointer at the same zoom.
      else pinch.current = { anchor: toMap(at), spread: 1, width: win.width }
    } else if (pointers.current.size === 2) {
      if (!pinched.current) onPickCancel?.()
      pinched.current = true
      const { mid, spread } = twoFingers()
      pinch.current = { anchor: toMap(mid), spread, width: win.width }
    }
  }

  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    if (!interactive || !pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    pendingMove.current = () => {
      const p = pinch.current
      if (pointers.current.size >= 2 && p) {
        const { mid, spread } = twoFingers()
        onViewChange?.(windowAround(map, p.anchor, mid, (p.width * p.spread) / spread))
      } else if (pointers.current.size === 1 && !pinched.current) {
        const [{ x, y }] = pointers.current.values()
        const at = fraction(x, y)
        if (onPick) onPick(placeAt(at), false)
        else if (p) onViewChange?.(windowAround(map, p.anchor, at, p.width))
      }
    }
    if (!frame.current) frame.current = requestAnimationFrame(runMove)
  }

  const onPointerEnd = (e: PointerEvent<HTMLElement>) => {
    if (!pointers.current.has(e.pointerId)) return
    // The last move first, so the map or pin ends up where the finger left it.
    runMove()
    pointers.current.delete(e.pointerId)
    if (pointers.current.size < 2) pinch.current = null
  }

  return (
    <div
      ref={ref}
      className={`relative min-h-0 flex-1 ${interactive ? 'touch-none select-none' : ''} ${className}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onLostPointerCapture={onPointerEnd}
    >
      <div
        ref={boxRef}
        role={interactive ? 'application' : 'img'}
        aria-label={label}
        className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-3xl shadow-2xl ${
          onPick ? 'cursor-crosshair' : interactive ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
        style={{ width: box.width, height: box.height }}
        onDoubleClick={() => {
          if (!onPick) onViewChange?.(fullWindow(map))
        }}
        onWheel={(e) => {
          if (!onViewChange || e.deltaY === 0) return
          const around = toMap(fraction(e.clientX, e.clientY))
          onViewChange(zoomWindow(map, win, e.deltaY < 0 ? WHEEL_ZOOM : 1 / WHEEL_ZOOM, around))
        }}
      >
        <MapCanvas map={map} win={win} width={box.width} height={box.height} />
        <svg viewBox={`${win.x} ${win.y} ${win.width} ${win.height}`} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
          {lines.map(([a, b], i) => {
            const p = project(map, a)
            const q = project(map, b)
            return (
              <line
                key={i}
                x1={p.x}
                y1={p.y}
                x2={q.x}
                y2={q.y}
                stroke="#facc15"
                strokeWidth={3}
                strokeDasharray="6 5"
                vectorEffect="non-scaling-stroke"
              />
            )
          })}
        </svg>
        {markers.map((m) => (
          <div
            key={m.key}
            className={`pointer-events-none absolute -translate-x-1/2 ${m.anchor === 'bottom' ? '-translate-y-full' : '-translate-y-1/2'}`}
            style={percent(m.at)}
          >
            {m.node}
          </div>
        ))}
      </div>
    </div>
  )
}

/** The star marking where a photo was really taken. */
export function AnswerStar({ size }: { size: number }) {
  return (
    <div
      aria-hidden
      className="flex items-center justify-center rounded-full bg-yellow-400 font-black text-amber-950 shadow-xl ring-4 ring-white"
      style={{ width: size, height: size, fontSize: size * 0.6 }}
    >
      ★
    </div>
  )
}

/** A player's own pin on the phone; its tip is at the bottom centre. */
export function Pin({ size }: { size: number }) {
  return (
    <svg aria-hidden width={size * 0.75} height={size} viewBox="0 0 24 32" className="drop-shadow-lg">
      <path d="M12 31C12 31 2 18.5 2 11a10 10 0 0 1 20 0c0 7.5-10 20-10 20z" fill="#dc2626" stroke="#fff" strokeWidth="2" />
      <circle cx="12" cy="11" r="4" fill="#fff" />
    </svg>
  )
}
