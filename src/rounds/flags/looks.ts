// What each flag looks like: its design, then its colors. Used to pick wrong options that
// resemble the right flag, so the answer isn't obvious.
export const LOOKS: Record<string, string> = {
  ae: 'horizontal green white black red', al: 'plain red black', ar: 'horizontal blue white', at: 'horizontal red white',
  au: 'stars blue white red', be: 'vertical black yellow red', bg: 'horizontal white green red', br: 'plain green yellow blue',
  ca: 'vertical red white', ch: 'cross red white', cl: 'horizontal red white blue', cn: 'stars red yellow',
  co: 'horizontal yellow blue red', cu: 'horizontal blue white red', cy: 'plain white orange', cz: 'horizontal white red blue',
  de: 'horizontal black red yellow', dk: 'cross red white', ee: 'horizontal blue black white', eg: 'horizontal red white black',
  es: 'horizontal red yellow', fi: 'cross white blue', fr: 'vertical blue white red', gb: 'cross blue white red',
  gl: 'horizontal red white', gr: 'horizontal blue white', hr: 'horizontal red white blue', hu: 'horizontal red white green',
  id: 'horizontal red white', ie: 'vertical green white orange', il: 'horizontal blue white', in: 'horizontal orange white green',
  is: 'cross blue white red', it: 'vertical green white red', jm: 'cross green yellow black', jp: 'plain white red',
  ke: 'horizontal black red green white', kp: 'horizontal blue white red', kr: 'plain white red blue black', lb: 'horizontal red white green',
  lt: 'horizontal yellow green red', lv: 'horizontal red white', ma: 'stars red green', mk: 'plain red yellow',
  mx: 'vertical green white red', ng: 'vertical green white', nl: 'horizontal red white blue', no: 'cross red white blue',
  nz: 'stars blue white red', pk: 'moon green white', pl: 'horizontal white red', pt: 'vertical green red yellow',
  qa: 'vertical red white', ro: 'vertical blue yellow red', ru: 'horizontal white blue red', sa: 'plain green white',
  se: 'cross blue yellow', so: 'stars blue white', th: 'horizontal red white blue', tn: 'moon red white', tr: 'moon red white',
  ua: 'horizontal blue yellow', us: 'horizontal red white blue', uy: 'horizontal white blue', vn: 'stars red yellow',
  za: 'plain red green blue black yellow white',
}

/** How alike two flags look, 0–3: shared colors count for two thirds and the design for the rest. */
export function flagSimilarity(a: string, b: string): number {
  if (!LOOKS[a] || !LOOKS[b]) return 0
  const [designA, ...colorsA] = LOOKS[a].split(' ')
  const [designB, ...colorsB] = LOOKS[b].split(' ')
  const shared = colorsA.filter((color) => colorsB.includes(color)).length
  return (2 * shared) / new Set([...colorsA, ...colorsB]).size + (designA === designB ? 1 : 0)
}
