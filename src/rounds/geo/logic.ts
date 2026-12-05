// "Var ligger det?": the big screen shows a photo and everyone drops a pin on a map
// on their phone. Scored like "Närmast vinner": a pin within the map's bullseye
// radius hits "pricken" (500), the closest pin scores 200 and the next closest 100,
// with ties sharing a place. It reveals after a drumroll once everyone has guessed,
// time runs out or the host asks.
import type { RoundContext, RoundDefinition, RoundUpdate } from '../../game/round'
import { PLACE_POINTS, placings, type ClosestPlace } from '../closest/logic'
import { distanceKm, isLatLng, MAPS, type LatLng, type MapId } from './geo'

export const AUTO_REVEAL_DELAY_MS = 1_500
/** Time to place a pin. */
export const QUESTION_MS = 40_000

export { PLACE_POINTS }
export type GeoPlace = ClosestPlace

export interface GeoImage {
  /** Where the browser loads the photo from. */
  src: string
  /** Photographer (or owner) and license, shown under the photo. */
  author?: string
  license?: string
}

export interface GeoQuestion {
  image: GeoImage
  /** Where the photo was taken. */
  answer: LatLng
  /** The place's name, shown on the reveal. */
  place: string
  map: MapId
  /** Optional nudge shown with the photo, e.g. "En borg". */
  hint?: string
  fact?: string
}

export interface GeoSetup {
  questions: GeoQuestion[]
}

export interface GeoState {
  questions: GeoQuestion[]
  index: number
  stage: 'question' | 'reveal' | 'done'
  /** Pin per player id. Pins can't be moved once sent. */
  guesses: Record<string, LatLng>
  revealAt: number | null
  /** The host asked for the reveal or time ran out, so a newcomer joining does not cancel it. */
  revealForced: boolean
  deadline: number
}

export type GeoIntent = { type: 'geo-guess'; questionIndex: number; guess: LatLng }

export type GeoAction = { type: 'geo-reveal' } | { type: 'geo-next' }

export type GeoView =
  | {
      kind: 'geo-question'
      questionIndex: number
      map: MapId
      hint?: string
      guessed: LatLng | null
      msLeft: number
    }
  | {
      kind: 'geo-result'
      questionIndex: number
      map: MapId
      guessed: LatLng | null
      answer: LatLng
      place: string
      distanceKm: number | null
      rank: GeoPlace | null
      points: number
    }

/** Distances are compared at 100 m precision, so near-identical pins tie. */
const roundKm = (km: number) => Math.round(km * 10) / 10

/**
 * Who placed. Every pin inside the bullseye counts as "exact"; then, as in
 * "Närmast vinner", the smallest remaining distance is "closest" and the next
 * "runnerUp" (so if someone hits the bullseye, the next best is runner-up).
 */
export function geoPlacings(guesses: Record<string, LatLng>, answer: LatLng, map: MapId): Record<string, GeoPlace> {
  const effective: Record<string, number> = {}
  for (const [playerId, guess] of Object.entries(guesses)) {
    const km = distanceKm(guess, answer)
    effective[playerId] = km <= MAPS[map].bullseyeKm ? 0 : roundKm(km)
  }
  return placings(effective, 0)
}

/** Every pin of the current question, closest first. */
export function rankedGuesses(state: GeoState): { playerId: string; guess: LatLng; km: number; place: GeoPlace | null }[] {
  const { answer, map } = state.questions[state.index]
  const places = geoPlacings(state.guesses, answer, map)
  return Object.entries(state.guesses)
    .map(([playerId, guess]) => ({ playerId, guess, km: distanceKm(guess, answer), place: places[playerId] ?? null }))
    .sort((a, b) => a.km - b.km)
}

export function hasGuessed(state: GeoState, playerId: string): boolean {
  return Object.hasOwn(state.guesses, playerId)
}

function everyoneGuessed(state: GeoState, ctx: RoundContext): boolean {
  const connected = ctx.players.filter((p) => p.connected)
  return connected.length > 0 && connected.every((p) => hasGuessed(state, p.id))
}

function reveal(state: GeoState): RoundUpdate<GeoState> {
  const { answer, map } = state.questions[state.index]
  const scoreDeltas: Record<string, number> = {}
  for (const [playerId, place] of Object.entries(geoPlacings(state.guesses, answer, map))) {
    scoreDeltas[playerId] = PLACE_POINTS[place]
  }
  return { state: { ...state, stage: 'reveal', revealAt: null, revealForced: false }, scoreDeltas }
}

/** Schedules, cancels or performs the reveal. */
function settle(state: GeoState, ctx: RoundContext): RoundUpdate<GeoState> {
  if (state.stage !== 'question') return { state }
  if (state.revealAt !== null && ctx.now >= state.revealAt) return reveal(state)
  if (state.revealForced) return { state }
  if (ctx.now >= state.deadline) {
    return { state: { ...state, revealAt: ctx.now + AUTO_REVEAL_DELAY_MS, revealForced: true } }
  }
  if (!everyoneGuessed(state, ctx)) {
    return { state: state.revealAt === null ? state : { ...state, revealAt: null } }
  }
  if (state.revealAt === null) return { state: { ...state, revealAt: ctx.now + AUTO_REVEAL_DELAY_MS } }
  return { state }
}

function atQuestion(state: GeoState, index: number, now: number): GeoState {
  return {
    ...state,
    index,
    stage: index < state.questions.length ? 'question' : 'done',
    guesses: {},
    revealAt: null,
    revealForced: false,
    deadline: now + QUESTION_MS,
  }
}

export const geo: RoundDefinition<GeoSetup, GeoState, GeoIntent, GeoAction, GeoView> = {
  start({ questions }, ctx) {
    return atQuestion(
      { questions, index: 0, stage: 'question', guesses: {}, revealAt: null, revealForced: false, deadline: 0 },
      0,
      ctx.now,
    )
  },

  parseIntent(data) {
    if (data.type !== 'geo-guess') return null
    const { questionIndex, guess } = data
    if (!Number.isInteger(questionIndex) || !isLatLng(guess)) return null
    return { type: 'geo-guess', questionIndex: questionIndex as number, guess: { lat: guess.lat, lng: guess.lng } }
  },

  onIntent(state, playerId, intent, ctx) {
    if (state.stage !== 'question' || intent.questionIndex !== state.index) return { state }
    if (ctx.now >= state.deadline) return settle(state, ctx)
    if (hasGuessed(state, playerId) || !ctx.players.some((p) => p.id === playerId)) return { state }
    return settle({ ...state, guesses: { ...state.guesses, [playerId]: intent.guess } }, ctx)
  },

  onHostAction(state, action, ctx) {
    switch (action.type) {
      case 'geo-reveal':
        if (state.stage !== 'question') return { state }
        return {
          state: {
            ...state,
            revealAt: Math.min(state.revealAt ?? Infinity, ctx.now + AUTO_REVEAL_DELAY_MS),
            revealForced: true,
          },
        }
      case 'geo-next':
        return state.stage === 'reveal' ? { state: atQuestion(state, state.index + 1, ctx.now) } : { state }
      default:
        return { state }
    }
  },

  onTick: settle,

  skip: (state, ctx) => ({ state: atQuestion(state, state.index + 1, ctx.now) }),

  shiftTime: (state, ms) => ({
    ...state,
    deadline: state.deadline + ms,
    revealAt: state.revealAt === null ? null : state.revealAt + ms,
  }),

  isFinished: (state) => state.stage === 'done',

  playerView(state, playerId, ctx) {
    const guessed = hasGuessed(state, playerId) ? state.guesses[playerId] : null
    const { answer, map, place, hint } = state.questions[state.index]
    if (state.stage === 'reveal') {
      const rank = geoPlacings(state.guesses, answer, map)[playerId] ?? null
      return {
        kind: 'geo-result',
        questionIndex: state.index,
        map,
        guessed,
        answer,
        place,
        distanceKm: guessed ? distanceKm(guessed, answer) : null,
        rank,
        points: rank ? PLACE_POINTS[rank] : 0,
      }
    }
    return {
      kind: 'geo-question',
      questionIndex: state.index,
      map,
      hint,
      guessed,
      msLeft: Math.max(0, state.deadline - ctx.now),
    }
  },
}
