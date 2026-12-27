import { describe, expect, it } from 'vitest'
import { fullWindow, MAP_IDS } from './geo'
import { MAP_SHAPES } from './mapData'
import { parseRings, ringsInView, traceRings } from './shapes'

const recorder = () => {
  const calls: string[] = []
  return {
    calls,
    moveTo: (x: number, y: number) => void calls.push(`M${x},${y}`),
    lineTo: (x: number, y: number) => void calls.push(`L${x},${y}`),
    closePath: () => void calls.push('Z'),
  }
}

describe('map shapes', () => {
  it('reads relative steps and negative numbers', () => {
    const [a, b, ...rest] = parseRings('M10 20l10 0l0 -10zM-4 0l2 2l-2 2z', 0.5)
    expect([...a.points]).toEqual([5, 10, 10, 10, 10, 5])
    expect(a).toMatchObject({ minX: 5, maxX: 10, minY: 5, maxY: 10 })
    expect([...b.points]).toEqual([-2, 0, -1, 1, -2, 2])
    expect(rest).toEqual([])
    expect(parseRings('', 1)).toEqual([])
  })

  it('draws only what is in view, without steps too small to see', () => {
    const rings = parseRings('M0 0l100 0l1 1l0 100zM500 500l10 0l0 10z', 1)
    const win = { x: 0, y: 0, width: 200, height: 200 }
    expect(ringsInView(rings, win)).toEqual([rings[0]])
    const ctx = recorder()
    traceRings(ctx, rings, win, 0.5)
    expect(ctx.calls).toEqual(['M0,0', 'L50,0', 'L50.5,50.5', 'Z'])
  })

  it('reads every map, and gets by with a fraction of the points on a phone', () => {
    for (const id of MAP_IDS) {
      const { focus, others, lakes, unit } = MAP_SHAPES[id]
      const rings = [focus, others, lakes].flatMap((path) => parseRings(path, unit))
      const all = rings.reduce((sum, r) => sum + r.points.length / 2, 0)
      expect(all).toBeGreaterThan(1000)
      const ctx = recorder()
      traceRings(ctx, rings, fullWindow(id), 0.75)
      expect(ctx.calls.join()).not.toContain('NaN')
      expect(ctx.calls.length).toBeLessThan(all * (id === 'varlden' ? 0.6 : 0.9))
    }
  })
})
