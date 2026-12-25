// "Vad svarar folk?" (Family Feud for individuals): a board of hidden answers, most
// common first. Players take turns in join order, one guess each. A guess on the board
// earns that answer's points; a miss or running out of time is a strike. Strikes are
// shared, and MAX_STRIKES of them end the question. The turn order carries on into the
// next question, so everyone gets equally many turns.
import type { Player } from '../../game/lobby'
import { matchAnswer, normalizeAnswer } from '../../game/matcher'
import { activePlayers, type RoundContext, type RoundDefinition, type RoundUpdate } from '../../game/round'
import { lowestScoring } from '../pass/logic'

export const MAX_STRIKES = 3
export const MAX_ANSWER_LENGTH = 80
export const ANSWER_MS = 20_000
/** How long a hit or miss is shown before the next player's turn. */
export const VERDICT_MS = 2_800
/** Points by place on the board, most common answer first. */
export const RANK_POINTS = [200, 160, 130, 100, 80, 60, 50, 40] as const
export const MAX_ANSWERS = RANK_POINTS.length

export interface SurveyAnswer {
  text: string
  /** Other ways to say the same thing. */
  aliases?: string[]
}

export interface SurveyQuestion {
  question: string
  /** Most common first. */
  answers: SurveyAnswer[]
}

export interface SurveySetup {
  questions: SurveyQuestion[]
}

export interface SurveyMiss {
  playerId: string
  text: string
}

export interface SurveyState {
  questions: SurveyQuestion[]
  index: number
  stage: 'answering' | 'verdict' | 'reveal' | 'done'
  /** Counts every turn of the round, so a late guess never lands on someone's next turn. */
  turn: number
  activeId: string
  /** Per answer: who found it, or null while it's hidden. */
  finders: (string | null)[]
  strikes: number
  /** Typed guesses that weren't on the board (timeouts are strikes, but not listed here). */
  misses: SurveyMiss[]
  /** The turn being shown in the verdict stage. `text` is null after a timeout. */
  last: { text: string | null; answerIndex: number | null } | null
  /** How many times the active player has said something already said, this turn. */
  repeats: number
  /** When the turn runs out; null outside the answering stage. */
  deadline: number | null
  /** When the verdict makes way for the next turn; null outside the verdict stage. */
  verdictUntil: number | null
}

export type SurveyIntent = { type: 'survey-guess'; questionIndex: number; turn: number; text: string }

export type SurveyAction =
  /** Hand the turn to the next player without a strike. */
  | { type: 'survey-pass-turn' }
  | { type: 'survey-reveal' }
  /** Host override on the reveal: a miss that should have counted as an answer nobody found. */
  | { type: 'survey-credit'; missIndex: number; answerIndex: number }
  | { type: 'survey-next' }

export type SurveyView =
  | { kind: 'survey-watch' }
  | { kind: 'survey-wait'; name: string; turnsLeft: number }
  | { kind: 'survey-answer'; questionIndex: number; turn: number; question: string; repeats: number; msLeft: number }
  | { kind: 'survey-verdict'; correct: boolean; timedOut: boolean; points: number }

export const pointsFor = (answerIndex: number): number => RANK_POINTS[answerIndex] ?? RANK_POINTS[MAX_ANSWERS - 1]

/** The board answer a guess means, or null. An exact match beats a near miss on another answer. */
export function findAnswer(text: string, answers: readonly SurveyAnswer[]): number | null {
  const accepted = answers.map((a) => [a.text, ...(a.aliases ?? [])])
  const given = normalizeAnswer(text)
  const exact = accepted.findIndex((list) => list.some((alias) => normalizeAnswer(alias) === given))
  if (exact !== -1) return exact
  const close = accepted.findIndex((list) => matchAnswer(text, list).correct)
  return close === -1 ? null : close
}

/** The next player in join order after `id`, skipping disconnected ones. */
export function nextPlayer(players: readonly Player[], id: string): Player | undefined {
  const pool = new Set(activePlayers(players).map((p) => p.id))
  const from = players.findIndex((p) => p.id === id)
  for (let step = 1; step <= players.length; step++) {
    const candidate = players[(from + step) % players.length]
    if (pool.has(candidate.id)) return candidate
  }
  return undefined
}

/** Turns until `playerId` is up, counting from `activeId`. */
function turnsUntil(players: readonly Player[], activeId: string, playerId: string): number {
  let id = activeId
  for (let turns = 1; turns <= players.length; turns++) {
    id = nextPlayer(players, id)?.id ?? id
    if (id === playerId) return turns
  }
  return players.length
}

const isOver = (state: SurveyState) => state.strikes >= MAX_STRIKES || state.finders.every((f) => f !== null)

const reveal = (state: SurveyState): SurveyState => ({ ...state, stage: 'reveal', deadline: null, verdictUntil: null })

function startTurn(state: SurveyState, activeId: string, now: number): SurveyState {
  return {
    ...state,
    stage: 'answering',
    turn: state.turn + 1,
    activeId,
    last: null,
    repeats: 0,
    deadline: now + ANSWER_MS,
    verdictUntil: null,
  }
}

function startQuestion(state: SurveyState, index: number, activeId: string, now: number): SurveyState {
  if (index >= state.questions.length) return { ...state, index, stage: 'done', deadline: null, verdictUntil: null }
  const fresh = { ...state, index, finders: state.questions[index].answers.map(() => null), strikes: 0, misses: [] }
  return startTurn(fresh, activeId, now)
}

const afterActive = (state: SurveyState, ctx: RoundContext) => nextPlayer(ctx.players, state.activeId)?.id ?? state.activeId

function strike(state: SurveyState, text: string | null, now: number): SurveyState {
  return {
    ...state,
    stage: 'verdict',
    strikes: state.strikes + 1,
    misses: text === null ? state.misses : [...state.misses, { playerId: state.activeId, text }],
    last: { text, answerIndex: null },
    deadline: null,
    verdictUntil: now + VERDICT_MS,
  }
}

export const survey: RoundDefinition<SurveySetup, SurveyState, SurveyIntent, SurveyAction, SurveyView> = {
  start({ questions }, ctx) {
    const first = lowestScoring(ctx.players)
    const empty: SurveyState = {
      questions,
      index: 0,
      stage: 'done',
      turn: 0,
      activeId: first?.id ?? '',
      finders: [],
      strikes: 0,
      misses: [],
      last: null,
      repeats: 0,
      deadline: null,
      verdictUntil: null,
    }
    return first ? startQuestion(empty, 0, first.id, ctx.now) : empty
  },

  parseIntent({ type, questionIndex, turn, text }) {
    if (type !== 'survey-guess' || !Number.isInteger(questionIndex) || !Number.isInteger(turn) || typeof text !== 'string') return null
    return { type, questionIndex: questionIndex as number, turn: turn as number, text: text.slice(0, MAX_ANSWER_LENGTH) }
  },

  onIntent(state, playerId, intent, ctx): RoundUpdate<SurveyState> {
    if (state.stage !== 'answering' || playerId !== state.activeId) return { state }
    if (intent.questionIndex !== state.index || intent.turn !== state.turn) return { state }
    if (state.deadline !== null && ctx.now >= state.deadline) return survey.onTick(state, ctx)
    const text = intent.text.trim()
    const given = normalizeAnswer(text)
    if (!given) return { state }

    const answerIndex = findAnswer(text, state.questions[state.index].answers)
    const alreadySaid =
      answerIndex === null ? state.misses.some((m) => normalizeAnswer(m.text) === given) : state.finders[answerIndex] !== null
    // Said before: no strike, try again while there's time.
    if (alreadySaid) return { state: { ...state, repeats: state.repeats + 1 } }
    if (answerIndex === null) return { state: strike(state, text, ctx.now) }
    return {
      state: {
        ...state,
        stage: 'verdict',
        finders: state.finders.map((f, i) => (i === answerIndex ? playerId : f)),
        last: { text, answerIndex },
        deadline: null,
        verdictUntil: ctx.now + VERDICT_MS,
      },
      scoreDeltas: { [playerId]: pointsFor(answerIndex) },
    }
  },

  onHostAction(state, action, ctx) {
    switch (action.type) {
      case 'survey-pass-turn':
        return { state: state.stage === 'answering' ? startTurn(state, afterActive(state, ctx), ctx.now) : state }
      case 'survey-reveal':
        return { state: state.stage === 'answering' || state.stage === 'verdict' ? reveal(state) : state }
      case 'survey-credit': {
        const { missIndex, answerIndex } = action
        const miss = state.misses[missIndex]
        if (state.stage !== 'reveal' || !miss || state.finders[answerIndex] !== null) return { state }
        return {
          state: {
            ...state,
            finders: state.finders.map((f, i) => (i === answerIndex ? miss.playerId : f)),
            misses: state.misses.filter((_, i) => i !== missIndex),
          },
          scoreDeltas: { [miss.playerId]: pointsFor(answerIndex) },
        }
      }
      case 'survey-next':
        if (state.stage !== 'reveal') return { state }
        return { state: startQuestion(state, state.index + 1, afterActive(state, ctx), ctx.now) }
      default:
        return { state }
    }
  },

  onTick(state, ctx) {
    if (state.stage === 'answering' && state.deadline !== null && ctx.now >= state.deadline) {
      return { state: strike(state, null, ctx.now) }
    }
    if (state.stage === 'verdict' && state.verdictUntil !== null && ctx.now >= state.verdictUntil) {
      return { state: isOver(state) ? reveal(state) : startTurn(state, afterActive(state, ctx), ctx.now) }
    }
    return { state }
  },

  skip(state, ctx) {
    // Whoever hadn't answered yet gets the first turn on the next question.
    const next = state.stage === 'answering' ? state.activeId : afterActive(state, ctx)
    return { state: startQuestion(state, state.index + 1, next, ctx.now) }
  },

  shiftTime: (state, ms) => ({
    ...state,
    deadline: state.deadline === null ? null : state.deadline + ms,
    verdictUntil: state.verdictUntil === null ? null : state.verdictUntil + ms,
  }),

  isFinished: (state) => state.stage === 'done',

  playerView(state, playerId, ctx) {
    if (state.stage === 'reveal' || state.stage === 'done') return { kind: 'survey-watch' }
    if (playerId === state.activeId) {
      if (state.stage === 'answering') {
        return {
          kind: 'survey-answer',
          questionIndex: state.index,
          turn: state.turn,
          question: state.questions[state.index].question,
          repeats: state.repeats,
          msLeft: Math.max(0, (state.deadline ?? ctx.now) - ctx.now),
        }
      }
      const hit = state.last?.answerIndex ?? null
      return { kind: 'survey-verdict', correct: hit !== null, timedOut: state.last?.text == null, points: hit === null ? 0 : pointsFor(hit) }
    }
    const active = ctx.players.find((p) => p.id === state.activeId)
    if (!active || isOver(state)) return { kind: 'survey-watch' }
    return { kind: 'survey-wait', name: active.name, turnsLeft: turnsUntil(ctx.players, state.activeId, playerId) }
  },
}
