// The final result is revealed like a medal ceremony: third place, second place, the
// winner and then the full list. The state lives in the game (not in the big screen's
// component) so the phones keep quiet about a placing until the big screen has shown it.
import type { Player } from './lobby'

export interface Finale {
  startedAt: number
  /** How many podium places have been shown, lowest place first. */
  revealed: number
  /** The ceremony is over and everyone's placing is shown. */
  done: boolean
}

export interface PodiumPlace {
  rank: number
  /** More than one if they share the place. */
  players: Player[]
}

/** A pause before the first drumroll. */
const OPENING_MS = 1_200
/** From one reveal to the next: time to cheer, then a drumroll. */
const CHEER_MS = 2_000
export const DRUMROLL_MS = 1_800
export const WINNER_DRUMROLL_MS = 3_000
/** From the winner to the full list. */
const CELEBRATE_MS = 4_500

export const startFinale = (now: number): Finale => ({ startedAt: now, revealed: 0, done: false })
/** Everything shown at once. */
export const endFinale = (finale: Finale): Finale => ({ ...finale, done: true })

/** The places on the podium in the order they're revealed: third (if any) first, the winner last. */
export function podium(rows: readonly { player: Player; rank: number }[]): PodiumPlace[] {
  return [3, 2, 1].flatMap((rank) => {
    const players = rows.filter((r) => r.rank === rank).map((r) => r.player)
    return players.length > 0 ? [{ rank, players }] : []
  })
}

/** Ms after the start when podium place `n` (1-based) of `places` is shown. The last one is the winner. */
export function revealTime(n: number, places: number): number {
  const drumrolls = n * DRUMROLL_MS + (n === places ? WINNER_DRUMROLL_MS - DRUMROLL_MS : 0)
  return OPENING_MS + (n - 1) * CHEER_MS + drumrolls
}

/** Shows whatever is due. Returns the same object when nothing changed. */
export function advanceFinale(finale: Finale, places: number, now: number): Finale {
  if (finale.done) return finale
  const elapsed = now - finale.startedAt
  if (elapsed >= revealTime(places, places) + CELEBRATE_MS) return { ...finale, revealed: places, done: true }
  let revealed = finale.revealed
  while (revealed < places && elapsed >= revealTime(revealed + 1, places)) revealed++
  return revealed === finale.revealed ? finale : { ...finale, revealed }
}

/** Whether a placing has been shown on the big screen yet. */
export function isRankShown(finale: Finale, places: readonly PodiumPlace[], rank: number): boolean {
  return finale.done || places.slice(0, finale.revealed).some((p) => p.rank === rank)
}
