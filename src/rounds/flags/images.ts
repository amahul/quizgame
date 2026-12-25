// The flags, all 4:3 (so the shape is no clue), from flag-icons (MIT, see images/LICENSE.txt).
// Kept as separate files, so phones never download them.
const files = import.meta.glob<string>('./images/*.svg', { eager: true, query: '?url&no-inline', import: 'default' })

export const flagUrl = (code: string): string | undefined => files[`./images/${code}.svg`]

/** Starts downloading a flag so it is there, under its tiles, when its question comes up. */
export function preloadFlag(code: string | undefined) {
  const url = code && flagUrl(code)
  if (url) new Image().src = url
}
