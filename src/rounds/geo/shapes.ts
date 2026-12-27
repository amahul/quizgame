// Draws the map outlines on a canvas. Old phones can't redraw a whole world of SVG paths
// while a finger moves, so only what is in view is drawn, and no finer than the screen shows.
import type { MapWindow } from './geo'

/** One closed outline, in map units: x and y by turns, with its bounding box. */
export interface Ring {
  points: Float32Array
  minX: number
  minY: number
  maxX: number
  maxY: number
}

/** Reads the path strings of mapData.ts: rings of "M x y", then "l dx dy" steps, then "z", in steps of `unit`. */
export function parseRings(path: string, unit: number): Ring[] {
  return path
    .split('z')
    .filter(Boolean)
    .map((ring) => {
      const numbers = ring.match(/-?\d+/g)!.map(Number)
      const points = new Float32Array(numbers.length)
      let [x, y, minX, minY, maxX, maxY] = [0, 0, Infinity, Infinity, -Infinity, -Infinity]
      for (let i = 0; i < numbers.length; i += 2) {
        x += numbers[i]
        y += numbers[i + 1]
        points[i] = x * unit
        points[i + 1] = y * unit
        minX = Math.min(minX, points[i])
        maxX = Math.max(maxX, points[i])
        minY = Math.min(minY, points[i + 1])
        maxY = Math.max(maxY, points[i + 1])
      }
      return { points, minX, minY, maxX, maxY }
    })
}

/** The rings that touch the window. */
export const ringsInView = (rings: readonly Ring[], win: MapWindow): Ring[] =>
  rings.filter((r) => r.maxX >= win.x && r.minX <= win.x + win.width && r.maxY >= win.y && r.minY <= win.y + win.height)

/** Points closer than this (canvas pixels) to the last one drawn are skipped. */
const MIN_STEP = 1

/** Adds the rings in view to the current path, scaled to canvas pixels. */
export function traceRings(ctx: Pick<CanvasPath, 'moveTo' | 'lineTo' | 'closePath'>, rings: readonly Ring[], win: MapWindow, scale: number): void {
  for (const { points } of ringsInView(rings, win)) {
    let lastX = (points[0] - win.x) * scale
    let lastY = (points[1] - win.y) * scale
    ctx.moveTo(lastX, lastY)
    for (let i = 2; i < points.length; i += 2) {
      const x = (points[i] - win.x) * scale
      const y = (points[i + 1] - win.y) * scale
      if (Math.abs(x - lastX) < MIN_STEP && Math.abs(y - lastY) < MIN_STEP) continue
      ctx.lineTo(x, y)
      lastX = x
      lastY = y
    }
    ctx.closePath()
  }
}
