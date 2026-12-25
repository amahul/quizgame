import { describe, expect, it } from 'vitest'
import type { RoundContext } from '../../game/round'
import { flags, isRightCountry, LAST_CHANCE_MS, pointsAt, TILE_COUNT, TILE_INTERVAL_MS, type FlagsState } from './logic'

const player = (id: string, connected = true) => ({ id, name: id, avatar: { emoji: '🦊', color: 'red' } as const, score: 0, connected })
const ctx = (now: number, ids = ['anna', 'bo']): RoundContext => ({ now, players: ids.map((id) => player(id)) })
const island = { country: 'Island', code: 'is' }
const usa = { country: 'USA', code: 'us', aliases: ['Amerika'] }
const start = (): FlagsState => flags.start({ items: [island, usa] }, ctx(1000))
const guess = (state: FlagsState, id: string, text: string, now: number, questionIndex = 0) =>
  flags.onIntent(state, id, { type: 'flags-guess', questionIndex, text }, ctx(now))
const ALL_OPEN = 1000 + TILE_COUNT * TILE_INTERVAL_MS

describe('isRightCountry', () => {
  it('forgives typos, case and accents', () => {
    for (const text of ['island', ' ISLAND ', 'Iland', 'Islnd']) expect(isRightCountry(text, island)).toBe(true)
    expect(isRightCountry('osterike', { country: 'Österrike', code: 'at' })).toBe(true)
    expect(isRightCountry('amerika', usa)).toBe(true)
  })

  it.each([
    ['Irland', 'Island'],
    ['Irak', 'Iran'],
    ['Slovakien', 'Slovenien'],
    ['Niger', 'Nigeria'],
    ['Nordkorea', 'Sydkorea'],
    ['Estland', 'Lettland'],
  ])('does not take %s as a typo of %s', (text, country) => {
    expect(isRightCountry(text, { country, code: 'xx' })).toBe(false)
  })

  it('does not take Poland for Holland', () => {
    expect(isRightCountry('Poland', { country: 'Nederländerna', code: 'nl', aliases: ['Holland'] })).toBe(false)
  })
})

describe('flags', () => {
  it('starts covered and removes one tile at a time, each once', () => {
    const state = start()
    expect(state.opened).toBe(0)
    expect([...state.order].sort((a, b) => a - b)).toEqual(Array.from({ length: TILE_COUNT }, (_, i) => i))
    expect(flags.onTick!(state, ctx(1000 + TILE_INTERVAL_MS - 1)).state.opened).toBe(0)
    expect(flags.onTick!(state, ctx(1000 + TILE_INTERVAL_MS * 3)).state.opened).toBe(3)
  })

  it('gives more points the earlier the answer', () => {
    const state = start()
    expect(pointsAt(state, 1000)).toBe(1000)
    expect(pointsAt(state, ALL_OPEN)).toBe(100)
    expect(pointsAt(state, ALL_OPEN + 5000)).toBe(100)
    const early = guess(state, 'anna', 'Island', 1000 + 6 * TILE_INTERVAL_MS)
    expect(early.scoreDeltas).toEqual({ anna: 775 })
  })

  it('locks a player out after a wrong guess, at no cost', () => {
    const wrong = guess(start(), 'anna', 'Norge', 2000)
    expect(wrong.scoreDeltas).toBeUndefined()
    expect(flags.playerView(wrong.state, 'anna', ctx(2000))).toMatchObject({ kind: 'flags-guess', status: 'locked' })
    expect(guess(wrong.state, 'anna', 'Island', 3000).scoreDeltas).toBeUndefined()
  })

  it('leaves time to answer once the whole flag shows, then reveals', () => {
    const open = flags.onTick!(start(), ctx(ALL_OPEN + LAST_CHANCE_MS - 1)).state
    expect(open).toMatchObject({ stage: 'playing', opened: TILE_COUNT })
    expect(guess(open, 'anna', 'Island', ALL_OPEN + 10).scoreDeltas).toEqual({ anna: 100 })
    expect(flags.onTick!(open, ctx(ALL_OPEN + LAST_CHANCE_MS)).state.stage).toBe('reveal')
    expect(guess(open, 'anna', 'Island', ALL_OPEN + LAST_CHANCE_MS).scoreDeltas).toBeUndefined()
  })

  it('reveals when everyone connected has guessed, then moves on to the end', () => {
    let state = guess(guess(start(), 'anna', 'Island', 2000).state, 'bo', 'Norge', 2500).state
    expect(state).toMatchObject({ stage: 'reveal', opened: TILE_COUNT })
    state = flags.onHostAction(state, { type: 'flags-next' }, ctx(9000)).state
    expect(state).toMatchObject({ stage: 'playing', index: 1, opened: 0, startedAt: 9000, guesses: {} })
    state = flags.onHostAction(state, { type: 'flags-reveal' }, ctx(9500)).state
    expect(flags.isFinished(flags.onHostAction(state, { type: 'flags-next' }, ctx(9900)).state)).toBe(true)
  })

  it('never tells phones the country before the reveal', () => {
    expect(JSON.stringify(flags.playerView(start(), 'anna', ctx(1000)))).not.toMatch(/Island|"is"/)
    const shown = flags.onHostAction(start(), { type: 'flags-reveal' }, ctx(2000)).state
    expect(flags.playerView(shown, 'anna', ctx(2000))).toMatchObject({ kind: 'flags-result', answer: 'Island', status: 'open' })
  })

  it('ignores stale, empty and unknown guesses', () => {
    const state = start()
    expect(guess(state, 'anna', 'USA', 2000, 1).state.guesses).toEqual({})
    expect(guess(state, 'anna', '  ', 2000).state.guesses).toEqual({})
    expect(guess(state, 'okänd', 'Island', 2000).state.guesses).toEqual({})
    expect(flags.parseIntent({ type: 'flags-guess', questionIndex: 0, text: 5 })).toBeNull()
  })

  it('loses no time to a pause', () => {
    const paused = flags.shiftTime(guess(start(), 'anna', 'Island', 2000).state, 60_000)
    expect(paused.startedAt).toBe(61_000)
    expect(paused.guesses.anna.at).toBe(62_000)
  })
})
