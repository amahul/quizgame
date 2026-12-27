import { describe, expect, it } from 'vitest'
import type { RoundContext } from '../../game/round'
import { celebs, columnsAt, findLookalikes, isRightCeleb, LAST_CHANCE_MS, POINTS_MS, pointsAt, QUESTION_MS, SHARPEN_MS, STEP_MS, STEPS, type CelebsState } from './logic'

const player = (id: string) => ({ id, name: id, avatar: { emoji: '🦊', color: 'red' } as const, score: 0, connected: true })
const ctx = (now: number): RoundContext => ({ now, players: ['anna', 'bo'].map(player) })
const zlatan = { name: 'Zlatan Ibrahimović', aliases: ['Zlatan', 'Ibrahimović'], category: 'Idrott', image: { src: 'zlatan.jpg' } }
const adele = { name: 'Adele', category: 'Artist', image: { src: 'adele.jpg' } }
const start = (): CelebsState => celebs.start({ items: [zlatan, adele] }, ctx(1000))
const guess = (state: CelebsState, id: string, text: string, now: number, questionIndex = 0) =>
  celebs.onIntent(state, id, { type: 'celebs-guess', questionIndex, text }, ctx(now))
const SHARP = 1000 + SHARPEN_MS

describe('celebs', () => {
  it('accepts the full name, the aliases and small typos', () => {
    for (const text of ['Zlatan Ibrahimovic', 'zlatan', 'ibrahimovic', 'Slatan']) expect(isRightCeleb(text, zlatan)).toBe(true)
    expect(isRightCeleb('Henrik Larsson', zlatan)).toBe(false)
  })

  it("does not take another celebrity's name as a typo", () => {
    const dolph = { name: 'Dolph Lundgren', aliases: ['Lundgren'] }
    const astrid = { name: 'Astrid Lindgren', aliases: ['Lindgren'] }
    const lookalikes = findLookalikes(dolph, [dolph, astrid, zlatan])
    expect(lookalikes).toEqual(['Lindgren'])
    expect(isRightCeleb('lindgren', { ...dolph, lookalikes })).toBe(false)
    expect(isRightCeleb('Lundgren', { ...dolph, lookalikes })).toBe(true)
    expect(isRightCeleb('Lundgrn', { ...dolph, lookalikes })).toBe(true)
  })

  it('goes from a few big pixels to sharp, with more pixels every step', () => {
    expect(columnsAt(0)).toBe(8)
    expect(columnsAt(STEPS)).toBeNull()
    for (let i = 1; i < STEPS; i++) expect(columnsAt(i)).toBeGreaterThan(columnsAt(i - 1)!)
    expect(celebs.onTick!(start(), ctx(1000 + STEP_MS - 1)).state.step).toBe(0)
    expect(celebs.onTick!(start(), ctx(1000 + STEP_MS * 7)).state.step).toBe(7)
  })

  it('gives more points the faster the answer', () => {
    expect(pointsAt(start(), 1000)).toBe(1000)
    expect(guess(start(), 'anna', 'Zlatan', 1000 + POINTS_MS / 2).scoreDeltas).toEqual({ anna: 550 })
    // Still falling once the photo is sharp, then flat until the time is up.
    expect(pointsAt(start(), SHARP)).toBeGreaterThan(100)
    expect(guess(start(), 'anna', 'Zlatan', 1000 + POINTS_MS).scoreDeltas).toEqual({ anna: 100 })
    expect(guess(start(), 'anna', 'Zlatan', SHARP + LAST_CHANCE_MS - 1).scoreDeltas).toEqual({ anna: 100 })
  })

  it('locks a player out after a wrong guess, at no cost', () => {
    const wrong = guess(start(), 'anna', 'Adele', 2000)
    expect(wrong.scoreDeltas).toBeUndefined()
    expect(celebs.playerView(wrong.state, 'anna', ctx(2000))).toMatchObject({ status: 'locked' })
    expect(guess(wrong.state, 'anna', 'Zlatan', 3000).scoreDeltas).toBeUndefined()
  })

  it('leaves time to answer once the photo is sharp, then reveals', () => {
    const sharp = celebs.onTick!(start(), ctx(SHARP + LAST_CHANCE_MS - 1)).state
    expect(sharp).toMatchObject({ stage: 'playing', step: STEPS })
    expect(celebs.onTick!(sharp, ctx(SHARP + LAST_CHANCE_MS)).state.stage).toBe('reveal')
  })

  it('reveals when everyone has guessed, then moves on to the end', () => {
    let state = guess(guess(start(), 'anna', 'Zlatan', 2000).state, 'bo', 'Adele', 2500).state
    expect(state).toMatchObject({ stage: 'reveal', step: STEPS })
    state = celebs.onHostAction(state, { type: 'celebs-next' }, ctx(9000)).state
    expect(state).toMatchObject({ stage: 'playing', index: 1, step: 0, startedAt: 9000, guesses: {} })
    state = celebs.onHostAction(state, { type: 'celebs-reveal' }, ctx(9500)).state
    expect(celebs.isFinished(celebs.onHostAction(state, { type: 'celebs-next' }, ctx(9900)).state)).toBe(true)
  })

  it('never sends phones the name or photo before the reveal', () => {
    expect(JSON.stringify(celebs.playerView(start(), 'anna', ctx(1000)))).not.toMatch(/zlatan/i)
    const shown = celebs.onHostAction(start(), { type: 'celebs-reveal' }, ctx(2000)).state
    expect(celebs.playerView(shown, 'anna', ctx(2000))).toMatchObject({ kind: 'celebs-result', answer: 'Zlatan Ibrahimović' })
  })

  it('tells phones how long is left, also after a pause', () => {
    expect(celebs.playerView(start(), 'anna', ctx(5000))).toMatchObject({ msLeft: QUESTION_MS - 4000 })
    expect(celebs.playerView(celebs.shiftTime(start(), 3000), 'anna', ctx(8000))).toMatchObject({ msLeft: QUESTION_MS - 4000 })
  })

  it('ignores stale, empty and unknown guesses', () => {
    expect(guess(start(), 'anna', 'Adele', 2000, 1).state.guesses).toEqual({})
    expect(guess(start(), 'anna', '  ', 2000).state.guesses).toEqual({})
    expect(guess(start(), 'okänd', 'Zlatan', 2000).state.guesses).toEqual({})
    expect(celebs.parseIntent({ type: 'celebs-guess', questionIndex: 0, text: 5 })).toBeNull()
  })

  it('loses no time to a pause', () => {
    const paused = celebs.shiftTime(guess(start(), 'anna', 'Zlatan', 2000).state, 60_000)
    expect(paused.startedAt).toBe(61_000)
    expect(paused.guesses.anna.at).toBe(62_000)
  })
})
