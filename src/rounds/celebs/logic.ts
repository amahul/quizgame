// "Gissa kändisen": a photo starts out as a few big pixels that get smaller and smaller.
// Guess who it is early for more points; a wrong guess locks you out of the photo. Once
// it is sharp there is more time to answer, the last of it for the minimum points.
import { matchAnswer, normalizeAnswer } from '../../game/matcher'
import type { RoundContext, RoundDefinition, RoundUpdate } from '../../game/round'

/** From a few big pixels to the sharp photo. */
export const SHARPEN_MS = 15_000
/** The photo gets more pixels this many times; the last step is the photo itself. */
export const STEPS = 20
export const STEP_MS = SHARPEN_MS / STEPS
/** Time left to answer once the photo is sharp. */
export const LAST_CHANCE_MS = 15_000
/** All the time there is to answer. */
export const QUESTION_MS = SHARPEN_MS + LAST_CHANCE_MS
/** The points fall for this long, a while into the sharp photo, and then stay at the minimum. */
export const POINTS_MS = 22_000
export const MAX_POINTS = 1000
export const MIN_POINTS = 100
export const MAX_GUESS_LENGTH = 60

export interface CelebItem {
  name: string
  /** Other accepted answers, such as a first name or surname that is enough. */
  aliases?: string[]
  /** Other celebrities' names that look like a typo of this one ("Lindgren" for Lundgren). */
  lookalikes?: string[]
  /** Shown from the start, e.g. "Artist" or "Kunglighet". */
  category: string
  image: { src: string; author?: string; license?: string }
}

export interface CelebsSetup {
  items: CelebItem[]
}

export interface CelebGuess {
  correct: boolean
  /** When the guess arrived (ms timestamp). */
  at: number
  points: number
}

export interface CelebsState {
  items: CelebItem[]
  index: number
  stage: 'playing' | 'reveal' | 'done'
  /** How many of the STEPS towards a sharp photo have been taken. */
  step: number
  startedAt: number
  /** One guess per player per photo. */
  guesses: Record<string, CelebGuess>
}

export type CelebsIntent = { type: 'celebs-guess'; questionIndex: number; text: string }

export type CelebsAction = { type: 'celebs-reveal' } | { type: 'celebs-next' }

export type CelebStatus = 'open' | 'correct' | 'locked'

export type CelebsView =
  | { kind: 'celebs-guess'; questionIndex: number; category: string; status: CelebStatus; points: number; msLeft: number }
  | { kind: 'celebs-result'; status: CelebStatus; points: number; answer: string }

type Names = Pick<CelebItem, 'name' | 'aliases' | 'lookalikes'>
const namesOf = ({ name, aliases = [] }: Names) => [name, ...aliases]

/** Forgives typos, but not somebody else's name spelled right. */
export function isRightCeleb(text: string, item: Names): boolean {
  if (!matchAnswer(text, namesOf(item)).correct) return false
  const given = normalizeAnswer(text)
  return !(item.lookalikes ?? []).some((name) => normalizeAnswer(name) === given)
}

/** Which of the others' names would pass as a typo of this one, for `lookalikes`. */
export function findLookalikes(item: Names, everyone: readonly Names[]): string[] {
  const own = new Set(namesOf(item).map(normalizeAnswer))
  return everyone.flatMap(namesOf).filter((name) => !own.has(normalizeAnswer(name)) && matchAnswer(name, namesOf(item)).correct)
}

/** Pixels across the photo at the start, and at the last step before it is sharp. */
const FIRST_COLUMNS = 8
const LAST_COLUMNS = 140

/**
 * How many pixels wide the photo is at a step, or null once it is sharp. The number grows
 * by the same share every step, so each step looks like an equally big improvement.
 */
export function columnsAt(step: number): number | null {
  if (step >= STEPS) return null
  return Math.round(FIRST_COLUMNS * (LAST_COLUMNS / FIRST_COLUMNS) ** (step / (STEPS - 1)))
}

export const statusOf = (state: CelebsState, playerId: string): CelebStatus => {
  if (!Object.hasOwn(state.guesses, playerId)) return 'open'
  return state.guesses[playerId].correct ? 'correct' : 'locked'
}

/** Points for a right answer right now: 1000 at the start, falling evenly to 100 over POINTS_MS. */
export function pointsAt(state: CelebsState, now: number): number {
  const progress = Math.min(1, Math.max(0, (now - state.startedAt) / POINTS_MS))
  return Math.round(MAX_POINTS - (MAX_POINTS - MIN_POINTS) * progress)
}

function atItem(state: CelebsState, index: number, now: number): CelebsState {
  return { ...state, index, stage: index < state.items.length ? 'playing' : 'done', step: 0, startedAt: now, guesses: {} }
}

const reveal = (state: CelebsState): CelebsState => ({ ...state, stage: 'reveal', step: STEPS })

function everyoneDone(state: CelebsState, ctx: RoundContext): boolean {
  const connected = ctx.players.filter((p) => p.connected)
  return connected.length > 0 && connected.every((p) => Object.hasOwn(state.guesses, p.id))
}

/** Sharpens the photo as far as is due and ends the question when everyone has guessed or time is up. */
function settle(state: CelebsState, ctx: RoundContext): RoundUpdate<CelebsState> {
  if (state.stage !== 'playing') return { state }
  const elapsed = ctx.now - state.startedAt
  if (elapsed >= QUESTION_MS || everyoneDone(state, ctx)) return { state: reveal(state) }
  const due = Math.min(STEPS, Math.floor(elapsed / STEP_MS))
  return { state: due > state.step ? { ...state, step: due } : state }
}

export const celebs: RoundDefinition<CelebsSetup, CelebsState, CelebsIntent, CelebsAction, CelebsView> = {
  start({ items }, ctx) {
    return atItem({ items, index: 0, stage: 'playing', step: 0, startedAt: 0, guesses: {} }, 0, ctx.now)
  },

  parseIntent(data) {
    if (data.type !== 'celebs-guess' || !Number.isInteger(data.questionIndex) || typeof data.text !== 'string') return null
    return { type: 'celebs-guess', questionIndex: data.questionIndex as number, text: data.text.slice(0, MAX_GUESS_LENGTH) }
  },

  onIntent(state, playerId, intent, ctx) {
    // Catch up first, so a guess after the time is up doesn't count.
    const current = settle(state, ctx).state
    if (current.stage !== 'playing' || intent.questionIndex !== current.index) return { state: current }
    if (Object.hasOwn(current.guesses, playerId) || !ctx.players.some((p) => p.id === playerId)) return { state: current }
    if (!intent.text.trim()) return { state: current }

    const correct = isRightCeleb(intent.text, current.items[current.index])
    const points = correct ? pointsAt(current, ctx.now) : 0
    const guessed = { ...current, guesses: { ...current.guesses, [playerId]: { correct, at: ctx.now, points } } }
    return { state: settle(guessed, ctx).state, scoreDeltas: correct ? { [playerId]: points } : undefined }
  },

  onHostAction(state, action, ctx) {
    switch (action.type) {
      case 'celebs-reveal':
        return { state: state.stage === 'playing' ? reveal(state) : state }
      case 'celebs-next':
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

  playerView(state, playerId, ctx) {
    const status = statusOf(state, playerId)
    const points = Object.hasOwn(state.guesses, playerId) ? state.guesses[playerId].points : 0
    const { name, category } = state.items[state.index]
    if (state.stage === 'reveal') return { kind: 'celebs-result', status, points, answer: name }
    return { kind: 'celebs-guess', questionIndex: state.index, category, status, points, msLeft: Math.max(0, state.startedAt + QUESTION_MS - ctx.now) }
  },
}
