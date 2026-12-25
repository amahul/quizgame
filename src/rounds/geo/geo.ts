// Pure map math for "Var ligger det?": the maps a question can use, a Mercator
// projection between latitude/longitude and map coordinates, and distances.
// Shared by the round logic, the phone and host maps and scripts/build-maps.ts.

export type MapId = 'sverige' | 'europa' | 'varlden'
export const MAP_IDS: readonly MapId[] = ['sverige', 'europa', 'varlden']

export interface LatLng {
  lat: number
  lng: number
}

export interface Point {
  x: number
  y: number
}

export interface MapDef {
  /** What the map shows, in degrees. */
  bounds: { west: number; east: number; south: number; north: number }
  /** Guesses at most this far off hit "pricken" (the bullseye). */
  bullseyeKm: number
  /** How far in the map can be zoomed: a few tens of km across Sweden, a few hundred across the world. */
  maxZoom: number
  /** Natural Earth country id drawn brighter than its neighbours, e.g. Sweden. */
  focus?: string
}

export const MAPS: Record<MapId, MapDef> = {
  sverige: { bounds: { west: 10.3, east: 24.6, south: 55.0, north: 69.4 }, bullseyeKm: 10, maxZoom: 24, focus: '752' },
  europa: { bounds: { west: -25, east: 45, south: 34, north: 71.5 }, bullseyeKm: 50, maxZoom: 32 },
  // Cut in the Bering Strait rather than at 180°, so Russia stays in one piece.
  varlden: { bounds: { west: -169, east: 191, south: -60, north: 83.7 }, bullseyeKm: 150, maxZoom: 64 },
}

/** Every map is this many units wide; its height follows from the projection. */
export const MAP_WIDTH = 1000

const EARTH_RADIUS_KM = 6371
const rad = (deg: number) => (deg * Math.PI) / 180
const deg = (r: number) => (r * 180) / Math.PI
const mercY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + rad(lat) / 2))

/** Map units per radian, the same horizontally and vertically (Mercator is conformal). */
function scale(id: MapId): number {
  const { west, east } = MAPS[id].bounds
  return MAP_WIDTH / rad(east - west)
}

export function mapSize(id: MapId): { width: number; height: number } {
  const { south, north } = MAPS[id].bounds
  return { width: MAP_WIDTH, height: Math.round((mercY(north) - mercY(south)) * scale(id)) }
}

/** The same longitude as the map counts it: the world map runs past 180°. */
function mapLng(id: MapId, lng: number): number {
  const { west, east } = MAPS[id].bounds
  return east - west === 360 && lng < west ? lng + 360 : lng
}

export function onMap(id: MapId, { lat, lng }: LatLng): boolean {
  const { west, east, south, north } = MAPS[id].bounds
  const x = mapLng(id, lng)
  return x >= west && x <= east && lat >= south && lat <= north
}

export function project(id: MapId, at: LatLng): Point {
  return projectRaw(id, { lat: at.lat, lng: mapLng(id, at.lng) })
}

/** `project` without wrapping longitudes, for shapes that continue past the map's edge. */
export function projectRaw(id: MapId, { lat, lng }: LatLng): Point {
  const { west, north } = MAPS[id].bounds
  return { x: rad(lng - west) * scale(id), y: (mercY(north) - mercY(lat)) * scale(id) }
}

export function unproject(id: MapId, { x, y }: Point): LatLng {
  const { west, north } = MAPS[id].bounds
  const m = mercY(north) - y / scale(id)
  const lng = west + deg(x / scale(id))
  return { lat: deg(2 * Math.atan(Math.exp(m)) - Math.PI / 2), lng: lng > 180 ? lng - 360 : lng }
}

/** Great-circle distance (haversine). */
export function distanceKm(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

export function isLatLng(value: unknown): value is LatLng {
  if (typeof value !== 'object' || value === null) return false
  const { lat, lng } = value as Record<string, unknown>
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  )
}

/** The part of a map that's visible, in map units. Always has the map's proportions. */
export interface MapWindow {
  x: number
  y: number
  width: number
  height: number
}

export function fullWindow(id: MapId): MapWindow {
  return { x: 0, y: 0, ...mapSize(id) }
}

/**
 * A window `width` units wide (kept between the whole map and its maxZoom) placed so
 * that map point `anchor` ends up at fraction `at` of the window (0–1 each way),
 * then pushed back inside the map.
 */
export function windowAround(id: MapId, anchor: Point, at: Point, width: number): MapWindow {
  const full = mapSize(id)
  const w = Math.min(full.width, Math.max(full.width / MAPS[id].maxZoom, width))
  const h = (w * full.height) / full.width
  const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), max)
  return { x: clamp(anchor.x - at.x * w, full.width - w), y: clamp(anchor.y - at.y * h, full.height - h), width: w, height: h }
}

/** Zooms `factor` times closer (below 1 zooms out), keeping map point `around` where it is on screen. */
export function zoomWindow(id: MapId, win: MapWindow, factor: number, around: Point): MapWindow {
  const at = { x: (around.x - win.x) / win.width, y: (around.y - win.y) / win.height }
  return windowAround(id, around, at, win.width / factor)
}
