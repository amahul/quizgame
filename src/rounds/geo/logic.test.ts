import { describe, expect, it } from 'vitest'
import type { Player } from '../../game/lobby'
import type { RoundContext } from '../../game/round'
import { CLOSEST_POINTS, EXACT_POINTS, RUNNER_UP_POINTS } from '../closest/logic'
import type { LatLng } from './geo'
import {
  AUTO_REVEAL_DELAY_MS,
  geo,
  geoPlacings,
  QUESTION_MS,
  rankedGuesses,
  type GeoQuestion,
  type GeoState,
} from './logic'

const kiruna: LatLng = { lat: 67.8558, lng: 20.2253 }
const questions: GeoQuestion[] = [
  { image: { src: 'kiruna.jpg' }, answer: kiruna, place: 'Kiruna', map: 'sverige' },
  { image: { src: 'paris.jpg' }, answer: { lat: 48.8584, lng: 2.2945 }, place: 'Paris', map: 'europa', hint: 'Ett torn' },
]

// Roughly 11 km per 0.1° of latitude.
const north = (km: number): LatLng => ({ lat: kiruna.lat + km / 111.2, lng: kiruna.lng })

const player = (id: string, connected = true): Player => ({
  id,
  name: id,
  avatar: { emoji: '🦊', color: 'red' },
  score: 0,
  connected,
})

const ctx = (now = 0, players = [player('anna'), player('bo'), player('cia')]): RoundContext => ({ players, now })

const pin = (state: GeoState, id: string, guess: LatLng, now = 0, c = ctx(now)) =>
  geo.onIntent(state, id, { type: 'geo-guess', questionIndex: state.index, guess }, c)

describe('geoPlacings', () => {
  it('gives the closest and second closest pins a place', () => {
    expect(geoPlacings({ a: north(50), b: north(30), c: north(200) }, kiruna, 'sverige')).toEqual({ a: 'runnerUp', b: 'closest' })
  })

  it('counts every pin inside the bullseye as exact, and the next best as runner-up', () => {
    expect(geoPlacings({ a: north(3), b: north(8), c: north(40), d: north(90) }, kiruna, 'sverige')).toEqual({
      a: 'exact',
      b: 'exact',
      c: 'runnerUp',
    })
  })

  it('uses a wider bullseye on the Europe map', () => {
    expect(geoPlacings({ a: north(40) }, kiruna, 'europa')).toEqual({ a: 'exact' })
    expect(geoPlacings({ a: north(40) }, kiruna, 'sverige')).toEqual({ a: 'closest' })
  })

  it('lets pins at the same distance share a place', () => {
    const east = { lat: kiruna.lat, lng: kiruna.lng + 20 / (111.2 * Math.cos((kiruna.lat * Math.PI) / 180)) }
    expect(geoPlacings({ a: north(20), b: east }, kiruna, 'sverige')).toEqual({ a: 'closest', b: 'closest' })
  })
})

describe('geo round', () => {
  it('records one pin per player and ignores changes, stale and unknown players', () => {
    let state = geo.start({ questions }, ctx())
    state = pin(state, 'anna', north(100)).state
    state = pin(state, 'anna', kiruna).state
    expect(state.guesses).toEqual({ anna: north(100) })
    expect(geo.onIntent(state, 'bo', { type: 'geo-guess', questionIndex: 1, guess: kiruna }, ctx()).state).toBe(state)
    expect(pin(state, 'ghost', kiruna).state).toBe(state)
  })

  it('validates untrusted intents', () => {
    expect(geo.parseIntent({ type: 'geo-guess', questionIndex: 0, guess: { lat: 59, lng: 18 } })).toEqual({
      type: 'geo-guess',
      questionIndex: 0,
      guess: { lat: 59, lng: 18 },
    })
    expect(geo.parseIntent({ type: 'geo-guess', questionIndex: 0, guess: { lat: 59, lng: 18, extra: 1 } })).toEqual({
      type: 'geo-guess',
      questionIndex: 0,
      guess: { lat: 59, lng: 18 },
    })
    expect(geo.parseIntent({ type: 'geo-guess', questionIndex: 0.5, guess: { lat: 59, lng: 18 } })).toBeNull()
    expect(geo.parseIntent({ type: 'geo-guess', questionIndex: 0, guess: { lat: 99, lng: 18 } })).toBeNull()
    expect(geo.parseIntent({ type: 'geo-guess', questionIndex: 0, guess: '59,18' })).toBeNull()
    expect(geo.parseIntent({ type: 'closest-guess', questionIndex: 0, value: 1 })).toBeNull()
  })

  it('reveals after everyone pinned and hands out points', () => {
    let state = geo.start({ questions }, ctx())
    state = pin(state, 'anna', north(5)).state
    state = pin(state, 'bo', north(60)).state
    state = pin(state, 'cia', north(400), 1000).state
    expect(state.revealAt).toBe(1000 + AUTO_REVEAL_DELAY_MS)
    const update = geo.onTick(state, ctx(1000 + AUTO_REVEAL_DELAY_MS))
    expect(update.state.stage).toBe('reveal')
    expect(update.scoreDeltas).toEqual({ anna: EXACT_POINTS, bo: RUNNER_UP_POINTS })
  })

  it('scores closest without a bullseye', () => {
    let state = geo.start({ questions }, ctx(0, [player('anna'), player('bo')]))
    state = pin(state, 'anna', north(30), 0, ctx(0, [player('anna'), player('bo')])).state
    state = pin(state, 'bo', north(60), 0, ctx(0, [player('anna'), player('bo')])).state
    const update = geo.onTick(state, ctx(AUTO_REVEAL_DELAY_MS))
    expect(update.scoreDeltas).toEqual({ anna: CLOSEST_POINTS, bo: RUNNER_UP_POINTS })
  })

  it('waits for a newcomer before an automatic reveal', () => {
    const two = [player('anna'), player('bo')]
    let state = geo.start({ questions }, ctx(0, two))
    state = pin(state, 'anna', kiruna, 0, ctx(0, two)).state
    state = pin(state, 'bo', kiruna, 0, ctx(0, two)).state
    expect(state.revealAt).not.toBeNull()
    state = geo.onTick(state, ctx(500)).state
    expect(state.revealAt).toBeNull()
  })

  it('lets the host force the reveal, and moves on with next', () => {
    let state = geo.start({ questions }, ctx())
    state = geo.onHostAction(state, { type: 'geo-reveal' }, ctx(100)).state
    expect(state.revealAt).toBe(100 + AUTO_REVEAL_DELAY_MS)
    state = geo.onTick(state, ctx(100 + AUTO_REVEAL_DELAY_MS)).state
    expect(state.stage).toBe('reveal')
    expect(rankedGuesses(state)).toEqual([])
    state = geo.onHostAction(state, { type: 'geo-next' }, ctx(5000)).state
    expect(state).toMatchObject({ index: 1, stage: 'question', guesses: {}, deadline: 5000 + QUESTION_MS })
  })

  it('ranks pins closest first', () => {
    let state = geo.start({ questions }, ctx())
    state = pin(state, 'anna', north(300)).state
    state = pin(state, 'bo', north(2)).state
    state = geo.onHostAction(state, { type: 'geo-reveal' }, ctx()).state
    state = geo.onTick(state, ctx(AUTO_REVEAL_DELAY_MS)).state
    const ranked = rankedGuesses(state)
    expect(ranked.map((r) => [r.playerId, r.place])).toEqual([
      ['bo', 'exact'],
      ['anna', 'runnerUp'],
    ])
    expect(ranked[1].km).toBeCloseTo(300, 0)
  })

  it('reveals when time runs out and ignores pins after that', () => {
    let state = geo.start({ questions }, ctx())
    state = pin(state, 'anna', kiruna).state
    state = geo.onTick(state, ctx(QUESTION_MS)).state
    expect(state.revealForced).toBe(true)
    state = pin(state, 'bo', kiruna, QUESTION_MS + 100).state
    expect(Object.keys(state.guesses)).toEqual(['anna'])
    const update = geo.onTick(state, ctx(QUESTION_MS + AUTO_REVEAL_DELAY_MS))
    expect(update.state.stage).toBe('reveal')
    expect(update.scoreDeltas).toEqual({ anna: EXACT_POINTS })
  })

  it('shifts the deadline and reveal after a pause, and finishes after the last question', () => {
    let state = geo.start({ questions }, ctx())
    state = geo.onHostAction(state, { type: 'geo-reveal' }, ctx()).state
    const shifted = geo.shiftTime(state, 10_000)
    expect(shifted.deadline).toBe(QUESTION_MS + 10_000)
    expect(shifted.revealAt).toBe(AUTO_REVEAL_DELAY_MS + 10_000)
    state = geo.skip(geo.skip(state, ctx()).state, ctx()).state
    expect(geo.isFinished(state)).toBe(true)
  })

  it('never shows the answer on phones before the reveal', () => {
    let state = geo.start({ questions }, ctx())
    state = geo.onHostAction(state, { type: 'geo-next' }, ctx()).state
    state = geo.skip(state, ctx()).state
    const view = geo.playerView(state, 'anna', ctx(1000))
    expect(view).toEqual({ kind: 'geo-question', questionIndex: 1, map: 'europa', hint: 'Ett torn', guessed: null, msLeft: QUESTION_MS - 1000 })
    expect(JSON.stringify(view)).not.toMatch(/Paris|48\.85|paris\.jpg/)
  })

  it('tells each phone its place, distance and points after the reveal', () => {
    let state = geo.start({ questions }, ctx())
    state = pin(state, 'anna', north(5)).state
    state = geo.onHostAction(state, { type: 'geo-reveal' }, ctx()).state
    state = geo.onTick(state, ctx(AUTO_REVEAL_DELAY_MS)).state
    const anna = geo.playerView(state, 'anna', ctx())
    expect(anna).toMatchObject({ kind: 'geo-result', rank: 'exact', points: EXACT_POINTS, place: 'Kiruna', answer: kiruna })
    expect(anna.kind === 'geo-result' && anna.distanceKm).toBeCloseTo(5, 0)
    expect(geo.playerView(state, 'bo', ctx())).toMatchObject({ kind: 'geo-result', guessed: null, rank: null, points: 0, distanceKm: null })
  })
})
