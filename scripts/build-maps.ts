// npx tsx scripts/build-maps.ts — regenerates src/rounds/geo/mapData.ts, the outlines
// for "Var ligger det?". Country shapes come from Natural Earth (public domain) via the
// world-atlas package. Each map is projected with src/rounds/geo/geo.ts, clipped to its
// bounds, simplified and stored as SVG path strings.
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { MAP_IDS, MAPS, mapSize, project, type MapId, type Point } from '../src/rounds/geo/geo'

const SOURCES: Record<MapId, string> = {
  sverige: 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-10m.json',
  europa: 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json',
}
/** Map units outside the visible area that are kept, so clipped edges stay hidden. */
const MARGIN = 20
/** Douglas–Peucker tolerance in map units (the maps are 1000 units wide). */
const TOLERANCE = 0.8

interface Topology {
  transform: { scale: [number, number]; translate: [number, number] }
  arcs: [number, number][][]
  objects: { countries: { geometries: { id?: string; type: string; arcs: unknown }[] } }
}

type Ring = [number, number][]

function decodeArcs(topo: Topology): Ring[] {
  const [sx, sy] = topo.transform.scale
  const [tx, ty] = topo.transform.translate
  return topo.arcs.map((arc) => {
    let x = 0
    let y = 0
    return arc.map(([dx, dy]) => {
      x += dx
      y += dy
      return [x * sx + tx, y * sy + ty] as [number, number]
    })
  })
}

function ring(arcIndexes: number[], arcs: Ring[]): Ring {
  const out: Ring = []
  for (const i of arcIndexes) {
    const arc = i < 0 ? [...arcs[~i]].reverse() : arcs[i]
    out.push(...(out.length ? arc.slice(1) : arc))
  }
  return out
}

function polygons(geometry: { type: string; arcs: unknown }, arcs: Ring[]): Ring[] {
  if (geometry.type === 'Polygon') return (geometry.arcs as number[][]).map((r) => ring(r, arcs))
  if (geometry.type === 'MultiPolygon') return (geometry.arcs as number[][][]).flatMap((p) => p.map((r) => ring(r, arcs)))
  return []
}

/** Sutherland–Hodgman against an axis-aligned rectangle. */
function clip(points: Point[], min: Point, max: Point): Point[] {
  const edges: [(p: Point) => boolean, (a: Point, b: Point) => Point][] = [
    [(p) => p.x >= min.x, (a, b) => ({ x: min.x, y: a.y + ((b.y - a.y) * (min.x - a.x)) / (b.x - a.x) })],
    [(p) => p.x <= max.x, (a, b) => ({ x: max.x, y: a.y + ((b.y - a.y) * (max.x - a.x)) / (b.x - a.x) })],
    [(p) => p.y >= min.y, (a, b) => ({ x: a.x + ((b.x - a.x) * (min.y - a.y)) / (b.y - a.y), y: min.y })],
    [(p) => p.y <= max.y, (a, b) => ({ x: a.x + ((b.x - a.x) * (max.y - a.y)) / (b.y - a.y), y: max.y })],
  ]
  let out = points
  for (const [inside, cut] of edges) {
    const input = out
    out = []
    for (let i = 0; i < input.length; i++) {
      const cur = input[i]
      const prev = input[(i + input.length - 1) % input.length]
      if (inside(cur)) {
        if (!inside(prev)) out.push(cut(prev, cur))
        out.push(cur)
      } else if (inside(prev)) out.push(cut(prev, cur))
    }
    if (out.length === 0) break
  }
  return out
}

function simplify(points: Point[], tolerance: number): Point[] {
  if (points.length < 3) return points
  const keep = new Uint8Array(points.length)
  keep[0] = keep[points.length - 1] = 1
  const stack: [number, number][] = [[0, points.length - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()!
    let worst = -1
    let worstDist = tolerance
    const { x: ax, y: ay } = points[a]
    const dx = points[b].x - ax
    const dy = points[b].y - ay
    const len = Math.hypot(dx, dy)
    for (let i = a + 1; i < b; i++) {
      // A closed ring starts and ends on the same point: measure from that point instead.
      const d =
        len === 0
          ? Math.hypot(points[i].x - ax, points[i].y - ay)
          : Math.abs(dy * (points[i].x - ax) - dx * (points[i].y - ay)) / len
      if (d > worstDist) {
        worst = i
        worstDist = d
      }
    }
    if (worst >= 0) {
      keep[worst] = 1
      stack.push([a, worst], [worst, b])
    }
  }
  return points.filter((_, i) => keep[i])
}

function toPath(points: Point[]): string {
  let d = ''
  let px = 0
  let py = 0
  points.forEach((p, i) => {
    const x = Math.round(p.x)
    const y = Math.round(p.y)
    if (i === 0) d += `M${x} ${y}`
    else if (x !== px || y !== py) d += `l${x - px} ${y - py}`
    px = x
    py = y
  })
  return d + 'z'
}

async function buildMap(id: MapId): Promise<{ focus: string; others: string }> {
  const topo = (await (await fetch(SOURCES[id])).json()) as Topology
  const arcs = decodeArcs(topo)
  const { width, height } = mapSize(id)
  const min = { x: -MARGIN, y: -MARGIN }
  const max = { x: width + MARGIN, y: height + MARGIN }
  const { west, east, south, north } = MAPS[id].bounds
  let focus = ''
  let others = ''
  for (const geometry of topo.objects.countries.geometries) {
    for (const raw of polygons(geometry, arcs)) {
      // Rings crossing the antimeridian (Russia) jump from +180 to −180; keep them in one piece.
      const lngs = raw.map(([lng]) => lng)
      const r: Ring = Math.max(...lngs) - Math.min(...lngs) > 180 ? raw.map(([lng, lat]) => [lng < 0 ? lng + 360 : lng, lat]) : raw
      // Skip rings far away from the map before projecting (Mercator blows up near the poles).
      if (r.every(([lng]) => lng < west - 20 || lng > east + 20) || r.every(([, lat]) => lat < south - 10 || lat > north + 10)) {
        continue
      }
      const projected = r.map(([lng, lat]) => project(id, { lat: Math.max(-85, Math.min(85, lat)), lng }))
      const clipped = simplify(clip(projected, min, max), TOLERANCE)
      if (clipped.length < 3) continue
      const d = toPath(clipped)
      if (MAPS[id].focus !== undefined && geometry.id === MAPS[id].focus) focus += d
      else others += d
    }
  }
  return { focus, others }
}

const shapes: Record<string, { focus: string; others: string }> = {}
for (const id of MAP_IDS) shapes[id] = await buildMap(id)

const out = `// Generated by scripts/build-maps.ts from Natural Earth (public domain) – do not edit.
import type { MapId } from './geo'

export const MAP_SHAPES: Record<MapId, { focus: string; others: string }> = ${JSON.stringify(shapes, null, 2)}
`
const file = join(import.meta.dirname, '..', 'src', 'rounds', 'geo', 'mapData.ts')
writeFileSync(file, out)
console.log(`Wrote ${file} (${Math.round(out.length / 1024)} kB)`)
