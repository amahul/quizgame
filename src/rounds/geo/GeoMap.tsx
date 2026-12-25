import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { fullWindow, mapSize, project, unproject, windowAround, zoomWindow, type LatLng, type MapId, type MapWindow, type Point } from './geo'
import { MAP_SHAPES } from './mapData'

export interface MapMarker {
  key: string
  at: LatLng
  node: ReactNode
  /** Where the marker sits on its point: centred (avatars) or standing on it (pins). */
  anchor?: 'center' | 'bottom'
}

/** Mouse-wheel zoom per notch. */
const WHEEL_ZOOM = 1.25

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
 * shows the whole map again.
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
  const { focus, others, lakes, unit } = MAP_SHAPES[map]
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<Pinch | null>(null)
  // Once two fingers have been down, lifting one must not drop the pin somewhere.
  const pinched = useRef(false)

  /** Where a screen position is, as a fraction of the box (0–1 each way). */
  const fraction = (el: HTMLElement, x: number, y: number): Point => {
    const rect = el.getBoundingClientRect()
    return { x: (x - rect.left) / rect.width, y: (y - rect.top) / rect.height }
  }
  const toMap = (f: Point): Point => ({ x: win.x + f.x * win.width, y: win.y + f.y * win.height })

  const twoFingers = (el: HTMLElement) => {
    const [a, b] = [...pointers.current.values()]
    const mid = fraction(el, (a.x + b.x) / 2, (a.y + b.y) / 2)
    return { mid, spread: Math.hypot(a.x - b.x, a.y - b.y) || 1 }
  }

  const percent = (at: LatLng) => {
    const p = project(map, at)
    return { left: `${((p.x - win.x) / win.width) * 100}%`, top: `${((p.y - win.y) / win.height) * 100}%` }
  }

  // Without onPick but with onViewChange the map only pans (drag) and zooms.
  const interactive = Boolean(onPick || onViewChange)

  return (
    <div ref={ref} className={`relative min-h-0 flex-1 ${className}`}>
      <div
        role={interactive ? 'application' : 'img'}
        aria-label={label}
        className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-3xl shadow-2xl ${
          onPick ? 'cursor-crosshair touch-none select-none' : interactive ? 'cursor-grab touch-none select-none active:cursor-grabbing' : ''
        }`}
        style={{ width: box.width, height: box.height }}
        onPointerDown={(e) => {
          if (!interactive) return
          e.currentTarget.setPointerCapture(e.pointerId)
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
          if (pointers.current.size === 1) {
            pinched.current = false
            const at = fraction(e.currentTarget, e.clientX, e.clientY)
            if (onPick) onPick(unproject(map, toMap(at)), true)
            // Pan: keep the grabbed spot under the pointer at the same zoom.
            else pinch.current = { anchor: toMap(at), spread: 1, width: win.width }
          } else if (pointers.current.size === 2) {
            if (!pinched.current) onPickCancel?.()
            pinched.current = true
            const { mid, spread } = twoFingers(e.currentTarget)
            pinch.current = { anchor: toMap(mid), spread, width: win.width }
          }
        }}
        onPointerMove={(e) => {
          if (!interactive || !pointers.current.has(e.pointerId)) return
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
          if (pointers.current.size >= 2 && pinch.current) {
            const { mid, spread } = twoFingers(e.currentTarget)
            const p = pinch.current
            onViewChange?.(windowAround(map, p.anchor, mid, (p.width * p.spread) / spread))
          } else if (pointers.current.size === 1 && !pinched.current) {
            const at = fraction(e.currentTarget, e.clientX, e.clientY)
            if (onPick) onPick(unproject(map, toMap(at)), false)
            else if (pinch.current) onViewChange?.(windowAround(map, pinch.current.anchor, at, pinch.current.width))
          }
        }}
        onPointerUp={(e) => endPointer(e.pointerId)}
        onPointerCancel={(e) => endPointer(e.pointerId)}
        onDoubleClick={() => {
          if (!onPick) onViewChange?.(fullWindow(map))
        }}
        onWheel={(e) => {
          if (!onViewChange || e.deltaY === 0) return
          const around = toMap(fraction(e.currentTarget, e.clientX, e.clientY))
          onViewChange(zoomWindow(map, win, e.deltaY < 0 ? WHEEL_ZOOM : 1 / WHEEL_ZOOM, around))
        }}
      >
        <svg viewBox={`${win.x} ${win.y} ${win.width} ${win.height}`} className="absolute inset-0 h-full w-full" aria-hidden>
          <rect x={win.x} y={win.y} width={win.width} height={win.height} fill="#1e3a8a" />
          <g transform={`scale(${unit})`} stroke="#1e1b4b" strokeLinejoin="round">
            <path d={others} fill="#a5b4fc" strokeWidth={1} vectorEffect="non-scaling-stroke" />
            <path d={focus} fill="#eef2ff" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
            <path d={lakes} fill="#1e3a8a" strokeWidth={0.5} vectorEffect="non-scaling-stroke" />
          </g>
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

  function endPointer(id: number) {
    pointers.current.delete(id)
    if (pointers.current.size < 2) pinch.current = null
  }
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
