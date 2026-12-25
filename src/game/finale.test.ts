import { describe, expect, it } from 'vitest'
import { advanceFinale, endFinale, isRankShown, podium, revealTime, startFinale } from './finale'
import { standings } from './game'

const players = (...scores: number[]) =>
  scores.map((score, i) => ({ id: `p${i}`, name: `p${i}`, avatar: { emoji: '🦊', color: 'red' } as const, score, connected: true }))
const places = (...scores: number[]) => podium(standings(players(...scores))).map((p) => [p.rank, p.players.map((x) => x.id)])

describe('podium', () => {
  it('goes from third place to the winner and leaves out the rest', () => {
    expect(places(10, 40, 30, 20)).toEqual([[3, ['p3']], [2, ['p2']], [1, ['p1']]])
  })
  it('lets players share a place', () => {
    expect(places(40, 40, 30, 10)).toEqual([[3, ['p2']], [1, ['p0', 'p1']]])
    expect(places(40, 30, 30, 10)).toEqual([[2, ['p1', 'p2']], [1, ['p0']]])
    expect(places(5, 5)).toEqual([[1, ['p0', 'p1']]])
  })
  it('works with one or two players', () => {
    expect(places(10)).toEqual([[1, ['p0']]])
    expect(places(10, 20)).toEqual([[2, ['p0']], [1, ['p1']]])
  })
})

describe('the ceremony', () => {
  it('shows one place at a time, then the list', () => {
    const start = startFinale(1000)
    const at = (ms: number) => advanceFinale(start, 3, 1000 + ms)
    expect(at(0)).toBe(start)
    for (const n of [1, 2, 3]) {
      expect(at(revealTime(n, 3) - 1).revealed).toBe(n - 1)
      expect(at(revealTime(n, 3))).toMatchObject({ revealed: n, done: false })
    }
    expect(at(60_000)).toMatchObject({ revealed: 3, done: true })
  })

  it('waits longest for the winner', () => {
    expect(revealTime(3, 3) - revealTime(2, 3)).toBeGreaterThan(revealTime(2, 3) - revealTime(1, 3))
  })

  it('only shows a placing once it is on the podium, and the rest at the end', () => {
    const steps = podium(standings(players(40, 30, 20, 10)))
    const third = { ...startFinale(0), revealed: 1 }
    expect([1, 2, 3, 4].map((rank) => isRankShown(third, steps, rank))).toEqual([false, false, true, false])
    expect([1, 2, 3, 4].map((rank) => isRankShown(endFinale(third), steps, rank))).toEqual([true, true, true, true])
  })
})
