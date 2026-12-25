import { describe, expect, it } from 'vitest'
import { emptyEntry, eraseLetter, guessText, isComplete, typeLetter, type Entry } from './tiles'

const type = (board: string, text: string, entry: Entry = emptyEntry(board)) =>
  [...text].reduce((e, letter) => typeLetter(board, e, letter), entry)

describe('filling in tiles', () => {
  it('fills tile after tile, across spaces and punctuation', () => {
    const board = '___, __'
    const entry = type(board, 'HANÄR')
    expect(guessText(board, entry)).toBe('HAN, ÄR')
    expect(isComplete(board, entry)).toBe(true)
    expect(typeLetter(board, entry, 'X')).toBe(entry)
  })

  it('starts from the tile the player tapped and overwrites what is there', () => {
    const board = '_____'
    const entry = type(board, 'OL', { ...type(board, 'PIXXT'), cursor: 2 })
    expect(guessText(board, entry)).toBe('PIOLT')
    expect(entry.cursor).toBe(4)
  })

  it('is only complete when no tile is empty', () => {
    expect(isComplete('___', type('___', 'AB'))).toBe(false)
    expect(isComplete('___', { ...type('___', 'AB', { letters: {}, cursor: 1 }) })).toBe(false)
  })
})

describe('erasing', () => {
  it('steps back one tile at a time, past spaces', () => {
    const board = '__ _'
    let entry = eraseLetter(board, type(board, 'VIÖ'))
    expect(entry).toEqual({ letters: { 0: 'V', 1: 'I' }, cursor: 3 })
    entry = eraseLetter(board, entry)
    expect(entry).toEqual({ letters: { 0: 'V' }, cursor: 1 })
    entry = eraseLetter(board, entry)
    expect(entry).toEqual({ letters: {}, cursor: 0 })
    expect(eraseLetter(board, entry)).toBe(entry)
  })

  it('clears the tapped tile without moving', () => {
    const entry = eraseLetter('___', { ...type('___', 'ABC'), cursor: 1 })
    expect(entry).toEqual({ letters: { 0: 'A', 2: 'C' }, cursor: 1 })
  })
})
