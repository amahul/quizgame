// npx tsx scripts/build-maps.ts — regenerates src/rounds/geo/mapData.ts, the outlines
// for "Var ligger det?". Country shapes come from Natural Earth (public domain) via the
// world-atlas package, and the big lakes from its GeoJSON release. Each map is projected with src/rounds/geo/geo.ts, clipped to its
// bounds, simplified and stored as SVG path strings, detailed enough for the map's maxZoom.
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { MAP_IDS, MAPS, mapSize, projectRaw, type MapId, type Point } from '../src/rounds/geo/geo'

const ATLAS = 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2'
const LAKES = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson'
/**
 * The source, how far a simplified line may stray (Douglas–Peucker) and the grid the
 * points are rounded to, both in map units (the maps are 1000 units wide). Lakes
 * smaller than `minLakeKm2` are left out.
 */
const DETAIL: Record<MapId, { source: string; tolerance: number; unit: number; lakes: string; minLakeKm2: number }> = {
  sverige: { source: `${ATLAS}/countries-10m.json`, tolerance: 0.15, unit: 0.1, lakes: `${LAKES}/ne_10m_lakes.geojson`, minLakeKm2: 100 },
  europa: { source: `${ATLAS}/countries-10m.json`, tolerance: 0.15, unit: 0.1, lakes: `${LAKES}/ne_10m_lakes.geojson`, minLakeKm2: 350 },
  varlden: { source: `${ATLAS}/countries-50m.json`, tolerance: 0.06, unit: 0.05, lakes: `${LAKES}/ne_50m_lakes.geojson`, minLakeKm2: 3000 },
}
/** Map units outside the visible area that are kept, so clipped edges stay hidden. */
const MARGIN = 20
/** Smaller islands than this (map units, either way) are left out. */
const MIN_SIZE = 0.25
/** Antarctica is below every map, and its ring round the pole can't be unwrapped. */
const ANTARCTICA = '010'

interface Topology {
  transform: { scale: [number, number]; translate: [number, number] }
  arcs: [number, number][][]
  objects: { countries: { geometries: { id?: string; type: string; arcs: unknown }[] } }
}

type Ring = [number, number][]

interface LakeCollection {
  features: { geometry: { type: 'Polygon'; coordinates: Ring[] } | { type: 'MultiPolygon'; coordinates: Ring[][] } }[]
}

/** Roughly the area inside a ring, good enough to tell big lakes from small ones. */
function areaKm2(ring: Ring): number {
  const kmPerDegree = 111.2
  const squash = Math.cos((ring[0][1] * Math.PI) / 180)
  let sum = 0
  ring.forEach(([x, y], i) => {
    const [px, py] = ring[(i + ring.length - 1) % ring.length]
    sum += px * y - x * py
  })
  return (Math.abs(sum) / 2) * kmPerDegree ** 2 * squash
}

/** The shores of every big enough lake, with their islands. */
async function lakeRings(source: string, minKm2: number): Promise<Ring[]> {
  const { features } = (await (await fetch(source)).json()) as LakeCollection
  return features
    .flatMap(({ geometry: g }) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates))
    .filter(([shore]) => areaKm2(shore) >= minKm2)
    .flat()
}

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

/** Undoes jumps from +180° to −180°, so a ring crossing the date line stays in one piece. */
function unwrap(ring: Ring): Ring {
  let shift = 0
  return ring.map(([lng, lat], i) => {
    const step = i === 0 ? 0 : lng - ring[i - 1][0]
    if (step > 180) shift -= 360
    else if (step < -180) shift += 360
    return [lng + shift, lat] as [number, number]
  })
}

function toPath(points: Point[], unit: number): string {
  let d = ''
  let px = 0
  let py = 0
  points.forEach((p, i) => {
    const x = Math.round(p.x / unit)
    const y = Math.round(p.y / unit)
    if (i === 0) d += `M${x} ${y}`
    else if (x !== px || y !== py) d += `l${x - px} ${y - py}`
    px = x
    py = y
  })
  return d + 'z'
}

interface MapShapes {
  unit: number
  focus: string
  others: string
  lakes: string
}

async function buildMap(id: MapId): Promise<MapShapes> {
  const { source, tolerance, unit, lakes: lakeSource, minLakeKm2 } = DETAIL[id]
  const topo = (await (await fetch(source)).json()) as Topology
  const arcs = decodeArcs(topo)
  const { width, height } = mapSize(id)
  const min = { x: -MARGIN, y: -MARGIN }
  const max = { x: width + MARGIN, y: height + MARGIN }
  const { west, east, south, north } = MAPS[id].bounds

  const draw = (rings: Ring[]): string => {
    let path = ''
    for (const raw of rings) {
      const unwrapped = unwrap(raw)
      // The same ring one turn away may be the one that's on the map (or both are, at its edges).
      for (const turn of [-360, 0, 360]) {
        const r: Ring = unwrapped.map(([lng, lat]) => [lng + turn, lat])
        // Skip rings far away from the map before projecting (Mercator blows up near the poles).
        if (r.every(([lng]) => lng < west - 20 || lng > east + 20) || r.every(([, lat]) => lat < south - 10 || lat > north + 10)) {
          continue
        }
        const projected = r.map(([lng, lat]) => projectRaw(id, { lat: Math.max(-85, Math.min(85, lat)), lng }))
        const clipped = simplify(clip(projected, min, max), tolerance)
        if (clipped.length < 3) continue
        const xs = clipped.map((p) => p.x)
        const ys = clipped.map((p) => p.y)
        if (Math.max(...xs) - Math.min(...xs) < MIN_SIZE && Math.max(...ys) - Math.min(...ys) < MIN_SIZE) continue
        path += toPath(clipped, unit)
      }
    }
    return path
  }

  let focus = ''
  let others = ''
  for (const geometry of topo.objects.countries.geometries) {
    if (geometry.id === ANTARCTICA) continue
    const d = draw(polygons(geometry, arcs))
    if (MAPS[id].focus !== undefined && geometry.id === MAPS[id].focus) focus += d
    else others += d
  }
  return { unit, focus, others, lakes: draw(await lakeRings(lakeSource, minLakeKm2)) }
}

const shapes: Record<string, MapShapes> = {}
for (const id of MAP_IDS) {
  shapes[id] = await buildMap(id)
  console.log(`${id}: ${Math.round(JSON.stringify(shapes[id]).length / 1024)} kB, of which lakes ${Math.round(shapes[id].lakes.length / 1024)} kB`)
}

const out = `// Generated by scripts/build-maps.ts from Natural Earth (public domain) – do not edit.
import type { MapId } from './geo'

/** SVG paths in steps of \`unit\` map units. */
export const MAP_SHAPES: Record<MapId, { unit: number; focus: string; others: string; lakes: string }> = ${JSON.stringify(shapes, null, 2)}
`
const file = join(import.meta.dirname, '..', 'src', 'rounds', 'geo', 'mapData.ts')
writeFileSync(file, out)
console.log(`Wrote ${file} (${Math.round(out.length / 1024)} kB)`)
