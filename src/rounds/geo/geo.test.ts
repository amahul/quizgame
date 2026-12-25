import { describe, expect, it } from 'vitest'
import { distanceKm, fullWindow, isLatLng, MAP_IDS, MAPS, mapSize, onMap, project, unproject, windowAround, zoomWindow } from './geo'

const stockholm = { lat: 59.3293, lng: 18.0686 }
const goteborg = { lat: 57.7089, lng: 11.9746 }

describe('distanceKm', () => {
  it('measures great-circle distances', () => {
    expect(distanceKm(stockholm, goteborg)).toBeGreaterThan(390)
    expect(distanceKm(stockholm, goteborg)).toBeLessThan(400)
    expect(distanceKm(stockholm, stockholm)).toBe(0)
  })

  it('is symmetric', () => {
    expect(distanceKm(stockholm, goteborg)).toBeCloseTo(distanceKm(goteborg, stockholm), 9)
  })
})

describe('projection', () => {
  it.each(MAP_IDS)('round-trips points on the %s map', (id) => {
    for (const p of [stockholm, goteborg, { lat: 67.85, lng: 20.22 }]) {
      const back = unproject(id, project(id, p))
      expect(back.lat).toBeCloseTo(p.lat, 9)
      expect(back.lng).toBeCloseTo(p.lng, 9)
    }
  })

  it.each(MAP_IDS)('puts the %s map corners on the edges of the map', (id) => {
    const { west, east, south, north } = MAPS[id].bounds
    const { width, height } = mapSize(id)
    expect(project(id, { lat: north, lng: west })).toEqual({ x: 0, y: 0 })
    const corner = project(id, { lat: south, lng: east })
    expect(corner.x).toBeCloseTo(width, 6)
    expect(corner.y).toBeCloseTo(height, 0)
  })

  it('the world map wraps past 180°', () => {
    const chukotka = { lat: 66, lng: -172 }
    const kamchatka = { lat: 56, lng: 160 }
    const alaska = { lat: 64, lng: -165 }
    expect(project('varlden', chukotka).x).toBeGreaterThan(project('varlden', kamchatka).x)
    expect(project('varlden', alaska).x).toBeLessThan(20)
    expect(unproject('varlden', project('varlden', chukotka)).lng).toBeCloseTo(-172, 9)
    expect(onMap('varlden', chukotka)).toBe(true)
    expect(onMap('varlden', { lat: -75, lng: 0 })).toBe(false)
    expect(onMap('europa', { lat: 50, lng: -30 })).toBe(false)
  })

  it('draws Sweden taller than wide and puts the north at the top', () => {
    const { width, height } = mapSize('sverige')
    expect(height).toBeGreaterThan(width)
    expect(project('sverige', stockholm).y).toBeLessThan(project('sverige', { lat: 55.6, lng: 13 }).y)
  })
})

describe('isLatLng', () => {
  it('accepts coordinates and rejects anything else', () => {
    expect(isLatLng(stockholm)).toBe(true)
    expect(isLatLng({ lat: 91, lng: 0 })).toBe(false)
    expect(isLatLng({ lat: 0, lng: -181 })).toBe(false)
    expect(isLatLng({ lat: NaN, lng: 0 })).toBe(false)
    expect(isLatLng({ lat: '59', lng: 18 })).toBe(false)
    expect(isLatLng(null)).toBe(false)
    expect(isLatLng([59, 18])).toBe(false)
  })
})

describe('map windows', () => {
  const full = fullWindow('sverige')

  it('zooms in around a point and keeps that point in place', () => {
    const around = { x: 400, y: 1200 }
    const zoomed = zoomWindow('sverige', full, 2, around)
    expect(zoomed.width).toBe(full.width / 2)
    expect(zoomed.height).toBeCloseTo(full.height / 2, 6)
    expect((around.x - zoomed.x) / zoomed.width).toBeCloseTo(around.x / full.width, 6)
    expect((around.y - zoomed.y) / zoomed.height).toBeCloseTo(around.y / full.height, 6)
  })

  it.each(MAP_IDS)('never zooms out past the whole %s map or in past its maxZoom', (id) => {
    const whole = fullWindow(id)
    expect(zoomWindow(id, whole, 0.5, { x: 500, y: 500 })).toEqual(whole)
    let win = whole
    for (let i = 0; i < 10; i++) win = zoomWindow(id, win, 2, { x: 500, y: 300 })
    expect(win.width).toBeCloseTo(whole.width / MAPS[id].maxZoom, 6)
  })

  it('stays inside the map when panned past an edge', () => {
    const win = windowAround('europa', { x: -300, y: -300 }, { x: 0.5, y: 0.5 }, 250)
    expect(win.x).toBe(0)
    expect(win.y).toBe(0)
    const far = windowAround('europa', { x: 5000, y: 5000 }, { x: 0.5, y: 0.5 }, 250)
    expect(far.x + far.width).toBeCloseTo(mapSize('europa').width, 6)
    expect(far.y + far.height).toBeCloseTo(mapSize('europa').height, 6)
  })
})
