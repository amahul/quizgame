// The tiles a player fills in on the phone. Pure: the phone keeps an Entry, and the
// host sends the board, where HIDDEN stands for each tile.
import { HIDDEN } from './logic'

export interface Entry {
  /** The player's letters, by position on the board. */
  letters: Readonly<Record<number, string>>
  /** The tile the next letter goes in; the board's length once past the last tile. */
  cursor: number
}

/** The first tile at or after `from`, or the board's length if there is none. */
function tileFrom(board: string, from: number): number {
  const i = [...board].indexOf(HIDDEN, from)
  return i === -1 ? [...board].length : i
}

export const emptyEntry = (board: string): Entry => ({ letters: {}, cursor: tileFrom(board, 0) })

/** Puts a letter in the current tile, replacing what's there, and moves on to the next. */
export function typeLetter(board: string, entry: Entry, letter: string): Entry {
  if ([...board][entry.cursor] !== HIDDEN) return entry
  return { letters: { ...entry.letters, [entry.cursor]: letter }, cursor: tileFrom(board, entry.cursor + 1) }
}

/** Clears the current tile, or if it's already empty, steps back and clears that one. */
export function eraseLetter(board: string, entry: Entry): Entry {
  let target = entry.cursor
  if (entry.letters[target] === undefined) {
    if (target === 0) return entry
    target = [...board].lastIndexOf(HIDDEN, target - 1)
    if (target === -1) return entry
  }
  const { [target]: _, ...letters } = entry.letters
  return { letters, cursor: target }
}

export const isComplete = (board: string, entry: Entry): boolean =>
  [...board].every((char, i) => char !== HIDDEN || entry.letters[i] !== undefined)

/** The whole guess, with spaces and punctuation from the board. */
export const guessText = (board: string, entry: Entry): string =>
  [...board].map((char, i) => (char === HIDDEN ? (entry.letters[i] ?? '') : char)).join('')
