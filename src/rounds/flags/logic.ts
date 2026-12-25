// "Gissa flaggan": a flag is covered by tiles that disappear one at a time. Guess the
// country early for more points; a wrong guess locks you out of the flag. Once the
// whole flag shows there are a few more seconds to answer for the minimum points.
import { editDistance, matchAnswer, normalizeAnswer } from '../../game/matcher'
import type { RoundContext, RoundDefinition, RoundUpdate } from '../../game/round'
import { seededShuffle } from '../letters/logic'
import { COUNTRIES } from './countries'

export const COLUMNS = 6
export const ROWS = 4
export const TILE_COUNT = COLUMNS * ROWS
/** One tile disappears this often. */
export const TILE_INTERVAL_MS = 1_250
/** Time left to answer once the whole flag shows. */
export const LAST_CHANCE_MS = 8_000
export const MAX_POINTS = 1000
export const MIN_POINTS = 100
export const MAX_GUESS_LENGTH = 60

export interface FlagItem {
  country: string
  /** Other accepted names. */
  aliases?: string[]
  /** Two-letter country code: the file name in images/. */
  code: string
}

export interface FlagsSetup {
  items: FlagItem[]
}

export interface FlagGuess {
  correct: boolean
  /** When the guess arrived (ms timestamp). */
  at: number
  points: number
}

export interface FlagsState {
  items: FlagItem[]
  index: number
  stage: 'playing' | 'reveal' | 'done'
  /** Tile numbers (row by row) in the order they disappear. */
  order: number[]
  /** How many tiles are gone. */
  opened: number
  startedAt: number
  /** One guess per player per flag. */
  guesses: Record<string, FlagGuess>
}

export type FlagsIntent = { type: 'flags-guess'; questionIndex: number; text: string }

export type FlagsAction = { type: 'flags-reveal' } | { type: 'flags-next' }

export type FlagStatus = 'open' | 'correct' | 'locked'

export type FlagsView =
  | { kind: 'flags-guess'; questionIndex: number; status: FlagStatus; points: number }
  | { kind: 'flags-result'; status: FlagStatus; points: number; answer: string }

const compact = (text: string) => normalizeAnswer(text).replaceAll(' ', '')

/**
 * Forgives typos like the other rounds, but only if no other country is a better
 * match. A single typo may be a tie ("Iland" for Island), a worse one may not.
 */
export function isRightCountry(text: string, item: FlagItem): boolean {
  const names = [item.country, ...(item.aliases ?? [])]
  if (!matchAnswer(text, names).correct) return false
  const given = compact(text)
  const own = names.map(compact)
  const distance = Math.min(...own.map((name) => editDistance(given, name)))
  const closestOther = Math.min(
    ...COUNTRIES.map(compact)
      .filter((name) => !own.includes(name))
      .map((name) => editDistance(given, name)),
  )
  return distance <= 1 ? distance <= closestOther : distance < closestOther
}

export const statusOf = (state: FlagsState, playerId: string): FlagStatus => {
  if (!Object.hasOwn(state.guesses, playerId)) return 'open'
  return state.guesses[playerId].correct ? 'correct' : 'locked'
}

/** Points for a right answer right now: 1000 at the start, falling evenly to 100 when the whole flag shows. */
export function pointsAt(state: FlagsState, now: number): number {
  const progress = Math.min(1, Math.max(0, (now - state.startedAt) / (TILE_COUNT * TILE_INTERVAL_MS)))
  return Math.round(MAX_POINTS - (MAX_POINTS - MIN_POINTS) * progress)
}

function atItem(state: FlagsState, index: number, now: number): FlagsState {
  return {
    ...state,
    index,
    stage: index < state.items.length ? 'playing' : 'done',
    order: seededShuffle(
      Array.from({ length: TILE_COUNT }, (_, i) => i),
      now + index,
    ),
    opened: 0,
    startedAt: now,
    guesses: {},
  }
}

const reveal = (state: FlagsState): FlagsState => ({ ...state, stage: 'reveal', opened: TILE_COUNT })

function everyoneDone(state: FlagsState, ctx: RoundContext): boolean {
  const connected = ctx.players.filter((p) => p.connected)
  return connected.length > 0 && connected.every((p) => Object.hasOwn(state.guesses, p.id))
}

/** Removes the tiles that are due and ends the question when everyone has guessed or time is up. */
function settle(state: FlagsState, ctx: RoundContext): RoundUpdate<FlagsState> {
  if (state.stage !== 'playing') return { state }
  const elapsed = ctx.now - state.startedAt
  if (elapsed >= TILE_COUNT * TILE_INTERVAL_MS + LAST_CHANCE_MS || everyoneDone(state, ctx)) return { state: reveal(state) }
  const due = Math.min(TILE_COUNT, Math.floor(elapsed / TILE_INTERVAL_MS))
  return { state: due > state.opened ? { ...state, opened: due } : state }
}

export const flags: RoundDefinition<FlagsSetup, FlagsState, FlagsIntent, FlagsAction, FlagsView> = {
  start({ items }, ctx) {
    return atItem({ items, index: 0, stage: 'playing', order: [], opened: 0, startedAt: 0, guesses: {} }, 0, ctx.now)
  },

  parseIntent(data) {
    if (data.type !== 'flags-guess' || !Number.isInteger(data.questionIndex) || typeof data.text !== 'string') return null
    return { type: 'flags-guess', questionIndex: data.questionIndex as number, text: data.text.slice(0, MAX_GUESS_LENGTH) }
  },

  onIntent(state, playerId, intent, ctx) {
    // Catch up first, so a guess after the time is up doesn't count.
    const current = settle(state, ctx).state
    if (current.stage !== 'playing' || intent.questionIndex !== current.index) return { state: current }
    if (Object.hasOwn(current.guesses, playerId) || !ctx.players.some((p) => p.id === playerId)) return { state: current }
    if (!intent.text.trim()) return { state: current }

    const correct = isRightCountry(intent.text, current.items[current.index])
    const points = correct ? pointsAt(current, ctx.now) : 0
    const guessed = { ...current, guesses: { ...current.guesses, [playerId]: { correct, at: ctx.now, points } } }
    return { state: settle(guessed, ctx).state, scoreDeltas: correct ? { [playerId]: points } : undefined }
  },

  onHostAction(state, action, ctx) {
    switch (action.type) {
      case 'flags-reveal':
        return { state: state.stage === 'playing' ? reveal(state) : state }
      case 'flags-next':
        return { state: state.stage === 'reveal' ? atItem(state, state.index + 1, ctx.now) : state }
      default:
        return { state }
    }
  },

  onTick: settle,

  skip: (state, ctx) => ({ state: atItem(state, state.index + 1, ctx.now) }),

  // Guess times shift too, so "how fast" on the reveal stays right.
  shiftTime: (state, ms) => ({
    ...state,
    startedAt: state.startedAt + ms,
    guesses: Object.fromEntries(Object.entries(state.guesses).map(([id, g]) => [id, { ...g, at: g.at + ms }])),
  }),

  isFinished: (state) => state.stage === 'done',

  playerView(state, playerId) {
    const status = statusOf(state, playerId)
    const points = Object.hasOwn(state.guesses, playerId) ? state.guesses[playerId].points : 0
    if (state.stage === 'reveal') return { kind: 'flags-result', status, points, answer: state.items[state.index].country }
    return { kind: 'flags-guess', questionIndex: state.index, status, points }
  },
}
