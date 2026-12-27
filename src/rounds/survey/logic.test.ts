import { describe, expect, it } from 'vitest'
import type { Player } from '../../game/lobby'
import type { RoundContext } from '../../game/round'
import { ANSWER_MS, findAnswer, nextPlayer, survey, VERDICT_MS, type SurveyQuestion, type SurveyState } from './logic'

const question: SurveyQuestion = {
  question: 'Nämn ett husdjur',
  answers: [{ text: 'Hund', aliases: ['valp'] }, { text: 'Katt' }, { text: 'Kanin' }, { text: 'Hamster' }],
}
const player = (id: string, score = 0, connected = true): Player => ({
  id,
  name: id,
  avatar: { emoji: '🦊', color: 'red' },
  score,
  connected,
})
const players = [player('anna'), player('bo'), player('cilla')]
const ctx = (now = 0, ps = players): RoundContext => ({ players: ps, now })
const start = (ps = players) => survey.start({ questions: [question, question] }, ctx(0, ps))
const guess = (s: SurveyState, id: string, text: string, now = 0) =>
  survey.onIntent(s, id, { type: 'survey-guess', questionIndex: s.index, turn: s.turn, text }, ctx(now))
/** Guesses as the active player and waits out the verdict. */
const play = (s: SurveyState, text: string) => survey.onTick(guess(s, s.activeId, text).state, ctx(VERDICT_MS)).state

describe('findAnswer', () => {
  it('accepts aliases, articles and small typos', () => {
    expect(findAnswer('en valp', question.answers)).toBe(0)
    expect(findAnswer('hamstr', question.answers)).toBe(3)
    expect(findAnswer('krokodil', question.answers)).toBeNull()
  })

  it('prefers an exact match to a near miss higher up', () => {
    expect(findAnswer('hatt', [{ text: 'Katt' }, { text: 'Hatt' }])).toBe(1)
  })
})

describe('nextPlayer', () => {
  it('goes round in join order and skips disconnected players', () => {
    expect(nextPlayer(players, 'cilla')?.id).toBe('anna')
    expect(nextPlayer([player('anna'), player('bo', 0, false), player('cilla')], 'anna')?.id).toBe('cilla')
    expect(nextPlayer([player('anna')], 'anna')?.id).toBe('anna')
  })
})

describe('survey round', () => {
  it('starts with the lowest scorer', () => {
    expect(start([player('anna', 100), player('bo', 50), player('cilla', 70)]).activeId).toBe('bo')
  })

  it('a hit gives points by rank, then the turn moves on', () => {
    const update = guess(start(), 'anna', 'katt')
    expect(update.scoreDeltas).toEqual({ anna: 160 })
    expect(update.state).toMatchObject({ stage: 'verdict', finders: [null, 'anna', null, null], out: [] })
    expect(survey.onTick(update.state, ctx(VERDICT_MS - 1)).state.stage).toBe('verdict')
    expect(survey.onTick(update.state, ctx(VERDICT_MS)).state).toMatchObject({ stage: 'answering', activeId: 'bo', turn: 2 })
  })

  it('ignores guesses out of turn and stale ones', () => {
    const s = start()
    expect(guess(s, 'bo', 'hund').state).toBe(s)
    expect(survey.onIntent(s, 'anna', { type: 'survey-guess', questionIndex: 0, turn: 0, text: 'hund' }, ctx()).state).toBe(s)
  })

  it('repeating a found answer or an earlier miss costs nothing', () => {
    let s = play(play(start(), 'hund'), 'krokodil')
    expect(s).toMatchObject({ activeId: 'cilla', out: ['bo'] })
    s = guess(s, 'cilla', 'valp').state
    s = guess(s, 'cilla', 'Krokodil').state
    expect(s).toMatchObject({ stage: 'answering', activeId: 'cilla', out: ['bo'], repeats: 2 })
  })

  it('running out of time puts the player out, late guesses included', () => {
    expect(survey.onTick(start(), ctx(ANSWER_MS)).state).toMatchObject({ stage: 'verdict', out: ['anna'], misses: [] })
    const late = guess(start(), 'anna', 'hund', ANSWER_MS)
    expect(late.scoreDeltas).toBeUndefined()
    expect(late.state.out).toEqual(['anna'])
  })

  it('goes on without those who missed until everyone is out, then the next player starts', () => {
    let s = play(play(start(), 'x1'), 'hund')
    expect(s).toMatchObject({ activeId: 'cilla', out: ['anna'] })
    s = play(s, 'x2')
    // Only bo is left, and keeps going alone.
    expect(s).toMatchObject({ stage: 'answering', activeId: 'bo', out: ['anna', 'cilla'] })
    s = play(s, 'katt')
    expect(s).toMatchObject({ stage: 'answering', activeId: 'bo' })
    s = play(s, 'x3')
    expect(s).toMatchObject({ stage: 'reveal', out: ['anna', 'cilla', 'bo'] })
    s = survey.onHostAction(s, { type: 'survey-next' }, ctx()).state
    expect(s).toMatchObject({ stage: 'answering', index: 1, activeId: 'bo', starterId: 'bo', out: [], misses: [] })
    expect(s.finders).toEqual([null, null, null, null])
  })

  it('does not wait for players who have left', () => {
    const left = [player('anna'), player('bo', 0, false), player('cilla', 0, false)]
    const missed = guess(start(), 'anna', 'x1').state
    expect(survey.onTick(missed, ctx(VERDICT_MS, left)).state.stage).toBe('reveal')
  })

  it('tells phones who is out, and counts turns without them', () => {
    const s = play(play(start(), 'x1'), 'hund')
    expect(survey.playerView(s, 'anna', ctx())).toEqual({ kind: 'survey-out', name: 'cilla' })
    expect(survey.playerView(s, 'bo', ctx())).toEqual({ kind: 'survey-wait', name: 'cilla', turnsLeft: 1 })
  })

  it('finding everything ends the question, and the last question ends the round', () => {
    let s = ['hund', 'katt', 'kanin', 'hamster'].reduce(play, start())
    expect(s.stage).toBe('reveal')
    s = survey.skip(survey.skip(s, ctx()).state, ctx()).state
    expect(survey.isFinished(s)).toBe(true)
  })

  it('the host can credit a miss on the reveal, once', () => {
    let s = play(start(), 'vovve')
    s = survey.onHostAction(s, { type: 'survey-reveal' }, ctx()).state
    const credit = { type: 'survey-credit', missIndex: 0, answerIndex: 0 } as const
    const update = survey.onHostAction(s, credit, ctx())
    expect(update.scoreDeltas).toEqual({ anna: 200 })
    expect(update.state).toMatchObject({ finders: ['anna', null, null, null], misses: [] })
    expect(survey.onHostAction(update.state, credit, ctx()).scoreDeltas).toBeUndefined()
  })

  it('the host can pass the turn on without putting anyone out', () => {
    expect(survey.onHostAction(start(), { type: 'survey-pass-turn' }, ctx()).state).toMatchObject({ activeId: 'bo', out: [] })
  })

  it('skip before an answer lets the same player start the next question', () => {
    expect(survey.skip(start(), ctx()).state).toMatchObject({ index: 1, activeId: 'anna' })
  })

  it('a pause loses no time', () => {
    const s = survey.shiftTime(start(), 60_000)
    expect(survey.onTick(s, ctx(60_000 + ANSWER_MS - 1)).state.stage).toBe('answering')
    const verdict = survey.shiftTime(guess(start(), 'anna', 'hund').state, 60_000)
    expect(survey.onTick(verdict, ctx(60_000)).state.stage).toBe('verdict')
  })

  it('phones see whose turn it is, never the answers', () => {
    const s = start()
    expect(survey.playerView(s, 'anna', ctx(5000))).toMatchObject({ kind: 'survey-answer', msLeft: ANSWER_MS - 5000 })
    expect(survey.playerView(s, 'cilla', ctx())).toEqual({ kind: 'survey-wait', name: 'anna', turnsLeft: 2 })
    for (const p of players) expect(JSON.stringify(survey.playerView(s, p.id, ctx()))).not.toMatch(/hund|hamster/i)
    expect(survey.playerView(guess(s, 'anna', 'kanin').state, 'anna', ctx())).toMatchObject({ correct: true, points: 130 })
  })

  it('parses only well-formed guesses', () => {
    const ok = { type: 'survey-guess', questionIndex: 0, turn: 1, text: 'hund' }
    expect(survey.parseIntent(ok)).toEqual(ok)
    expect(survey.parseIntent({ ...ok, turn: 'x' })).toBeNull()
    expect(survey.parseIntent({ ...ok, text: 4 })).toBeNull()
  })
})
