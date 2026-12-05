// Which questions earlier games on this computer used, and when, so new games
// prefer fresh ones and otherwise the ones that have rested longest. Stored in
// localStorage as { "packId/itemId": lastPlayedMs }; every access is guarded and
// failures just mean no history.
const KEY = 'quizgame.usedItems'

/** usageKey → when it was last played (ms since epoch; 0 = some time long ago). */
export type UsageHistory = Map<string, number>

/**
 * Reads stored history. Accepts the current object format and the old plain list
 * of keys (from before play times were stored), which counts as played long ago.
 */
export function parseUsed(data: unknown): UsageHistory {
  const used: UsageHistory = new Map()
  if (Array.isArray(data)) {
    for (const key of data) if (typeof key === 'string') used.set(key, 0)
  } else if (typeof data === 'object' && data !== null) {
    for (const [key, at] of Object.entries(data)) {
      if (typeof at === 'number' && Number.isFinite(at)) used.set(key, at)
    }
  }
  return used
}

/** The history with `keys` played at `now`. */
export function withPlayed(used: ReadonlyMap<string, number>, keys: Iterable<string>, now: number): UsageHistory {
  const next = new Map(used)
  for (const key of keys) next.set(key, now)
  return next
}

export function loadUsed(): UsageHistory {
  try {
    return parseUsed(JSON.parse(localStorage.getItem(KEY) ?? '[]'))
  } catch {
    return new Map()
  }
}

export function markUsed(keys: Iterable<string>, now: number): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(withPlayed(loadUsed(), keys, now))))
  } catch {
    // History is a nicety; the game works without it.
  }
}

export function resetUsed(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nothing to reset if storage is unavailable.
  }
}
