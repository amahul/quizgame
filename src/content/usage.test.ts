import { describe, expect, it } from 'vitest'
import { parseUsed, withPlayed } from './usage'

describe('parseUsed', () => {
  it('reads play times', () => {
    expect(parseUsed({ 'a/1': 100, 'b/2': 200 })).toEqual(new Map([['a/1', 100], ['b/2', 200]]))
  })

  it('reads the old list format as played long ago', () => {
    expect(parseUsed(['a/1', 'b/2', 3])).toEqual(new Map([['a/1', 0], ['b/2', 0]]))
  })

  it('ignores garbage', () => {
    expect(parseUsed({ 'a/1': 'x', 'b/2': NaN, 'c/3': 5 })).toEqual(new Map([['c/3', 5]]))
    expect(parseUsed(null)).toEqual(new Map())
    expect(parseUsed('a/1')).toEqual(new Map())
  })
})

describe('withPlayed', () => {
  it('stamps new and replayed keys with the time, keeping the rest', () => {
    const used = new Map([['a/1', 100], ['b/2', 200]])
    expect(withPlayed(used, ['b/2', 'c/3'], 900)).toEqual(new Map([['a/1', 100], ['b/2', 900], ['c/3', 900]]))
    expect(used.get('b/2')).toBe(200)
  })
})
