import { motion } from 'framer-motion'
import type { Player } from '../game/lobby'
import { AvatarBadge, type AnswerResult } from './AvatarBadge'

/** Everyone's avatar on a reveal, ringed by how they did. Those who didn't answer are dimmed. */
export function AnswerResults({ players, resultOf }: { players: Player[]; resultOf: (playerId: string) => AnswerResult | undefined }) {
  // Fifteen players have to fit on one row.
  const size = players.length > 10 ? 38 : 48
  return (
    <ul className="flex flex-wrap gap-4 p-1.5">
      {players.map((p, i) => {
        const result = resultOf(p.id)
        return (
          <motion.li
            key={p.id}
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: result ? 1 : 0.3 }}
            transition={{ delay: i * 0.04, type: 'spring', bounce: 0.5 }}
          >
            <AvatarBadge avatar={p.avatar} size={size} result={result} />
          </motion.li>
        )
      })}
    </ul>
  )
}
