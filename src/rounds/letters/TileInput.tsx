import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { strings } from '../../i18n'
import { usePlayerStore } from '../../player/playerStore'
import { HIDDEN, isHideable } from './logic'
import { emptyEntry, eraseLetter, guessText, isComplete, typeLetter, type Entry } from './tiles'

/** If a guess gets no reaction (lost during a reconnect), let the player send it again. */
const RESEND_AFTER_MS = 4_000

const KEY_ROWS = ['QWERTYUIOPÅ', 'ASDFGHJKLÖÄ', 'ZXCVBNM']
const DIGIT_ROW = '1234567890'

/** Tile sizes in px by number of tiles; a long word shrinks them further to fit the screen. */
const TILE_SIZES = [
  { maxTiles: 18, width: 36, height: 'h-11', text: 'text-2xl' },
  { maxTiles: 30, width: 30, height: 'h-10', text: 'text-xl' },
  { maxTiles: Infinity, width: 25, height: 'h-8', text: 'text-lg' },
] as const
const TILE_GAP = 3

/**
 * The same tiles as on the big screen, all empty (flipped letters only show there), filled in with a built-in keyboard: tap a tile,
 * then type, and the letters carry on into the next tiles. It has its own keyboard
 * because the phone's would cover the tiles and autocorrect the letters.
 */
export function TileInput({ questionIndex, board: boardText, digits }: { questionIndex: number; board: string; digits: boolean }) {
  const t = strings.phone.letters
  const send = usePlayerStore((s) => s.send)
  const [entry, setEntry] = useState<Entry>(() => emptyEntry(boardText))
  const [sent, setSent] = useState(false)
  const cursorRef = useRef<HTMLButtonElement>(null)
  const complete = isComplete(boardText, entry)

  useEffect(() => {
    if (!sent) return
    const timer = setTimeout(() => setSent(false), RESEND_AFTER_MS)
    return () => clearTimeout(timer)
  }, [sent])

  const press = (letter: string) => !sent && setEntry((e) => typeLetter(boardText, e, letter))
  const erase = () => !sent && setEntry((e) => eraseLetter(boardText, e))
  const submit = () => {
    if (!complete || sent) return
    setSent(true)
    send({ type: 'letters-guess', questionIndex, text: guessText(boardText, entry) })
  }

  // A real keyboard works too, for anyone playing on a computer.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'Backspace') erase()
      else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) submit()
      else if ([...e.key].length === 1 && isHideable(e.key)) press(e.key.toLocaleUpperCase('sv'))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // Long proverbs on small phones: keep the current tile clear of the keyboard.
  // (Braces matter: newer browsers return a promise here, which React would take for a cleanup.)
  useEffect(() => {
    cursorRef.current?.scrollIntoView({ block: 'nearest' })
  }, [entry.cursor])

  const board = [...boardText]
  const words: number[][] = [[]]
  board.forEach((char, i) => (char === ' ' ? words.push([]) : words[words.length - 1].push(i)))
  const tileNumbers = new Map(board.flatMap((c, i) => (c === HIDDEN ? [i] : [])).map((i, n) => [i, n + 1]))
  const size = TILE_SIZES.find((s) => tileNumbers.size <= s.maxTiles)!
  const longest = Math.max(...words.map((w) => w.length))
  // The page is at most 28rem wide with 1rem padding on each side.
  const width = `min(${size.width}px, calc((min(100vw, 28rem) - 2rem - ${(longest - 1) * TILE_GAP}px) / ${longest}))`

  return (
    <div className="flex flex-1 flex-col gap-4">
      <div role="group" aria-label={t.tiles} className="flex flex-1 flex-wrap content-center justify-center gap-x-4 gap-y-1.5">
        {words.map((word, w) => (
          <div key={w} className="flex" style={{ gap: TILE_GAP }}>
            {word.map((i) => {
              const number = tileNumbers.get(i)
              if (number === undefined) {
                return (
                  <span key={i} className={`self-end font-black ${size.text}`}>
                    {board[i]}
                  </span>
                )
              }
              const letter = entry.letters[i] ?? null
              const isCursor = i === entry.cursor && !sent
              return (
                <button
                  key={i}
                  ref={isCursor ? cursorRef : undefined}
                  type="button"
                  aria-label={t.tile(number, letter)}
                  aria-current={isCursor}
                  onClick={() => setEntry((e) => ({ ...e, cursor: i }))}
                  style={{ width }}
                  className={`flex touch-manipulation scroll-mb-72 items-center justify-center rounded-md font-black uppercase ${size.height} ${size.text} ${
                    letter ? 'border-b-4 border-amber-500 bg-amber-200 text-amber-950' : 'border-b-4 border-indigo-900 bg-indigo-500'
                  } ${isCursor ? 'ring-3 ring-yellow-300' : ''}`}
                >
                  {letter}
                </button>
              )
            })}
          </div>
        ))}
      </div>

      <div className="sticky bottom-0 -mx-3 flex flex-col gap-1.5 rounded-t-2xl bg-indigo-950 px-1 pt-2 pb-1">
        <p className="text-center text-sm text-indigo-200">{complete ? t.oneTry : t.fillAll}</p>
        {[...(digits ? [DIGIT_ROW] : []), ...KEY_ROWS].map((row, r, rows) => (
          <div key={row} className="flex justify-center gap-1">
            {[...row].map((key) => (
              <Key key={key} label={key} onPress={() => press(key)}>
                {key}
              </Key>
            ))}
            {r === rows.length - 1 && (
              <Key label={t.erase} onPress={erase} wide>
                ⌫
              </Key>
            )}
          </div>
        ))}
        <motion.button
          type="button"
          onClick={submit}
          whileTap={{ scale: 0.95 }}
          disabled={!complete || sent}
          className="mx-2 rounded-2xl bg-gradient-to-br from-amber-300 to-orange-400 py-2.5 text-2xl font-black text-orange-950 shadow-xl disabled:opacity-40"
        >
          {t.guess}
        </motion.button>
      </div>
    </div>
  )
}

function Key({ label, onPress, wide = false, children }: { label: string; onPress: () => void; wide?: boolean; children: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      // On touch down rather than click: with two thumbs, a click only fires for the first finger.
      onPointerDown={(e) => e.button === 0 && onPress()}
      // Keyboard and screen reader activation has no pointer (detail 0).
      onClick={(e) => e.detail === 0 && onPress()}
      className={`h-11 touch-manipulation rounded-md bg-white/20 text-xl font-bold select-none active:bg-white/50 ${
        wide ? 'flex-[2] max-w-20' : 'max-w-10 flex-1'
      }`}
    >
      {children}
    </button>
  )
}
