import { AVATAR_COLORS, type Avatar } from '../game/avatars'

export type AnswerResult = 'correct' | 'wrong'

const RESULT_STYLES = {
  correct: { ring: 'ring-green-400', badge: 'bg-green-700', mark: '✓' },
  wrong: { ring: 'ring-red-500', badge: 'bg-red-700', mark: '✗' },
} as const

/** A player's avatar. `result` puts a green ✓ ring or a red ✗ ring around it. */
export function AvatarBadge({ avatar, size, result }: { avatar: Avatar; size: number; result?: AnswerResult }) {
  const style = result && RESULT_STYLES[result]
  const mark = Math.max(20, size * 0.36)
  return (
    <div
      aria-hidden
      data-result={result}
      className={`relative flex shrink-0 items-center justify-center rounded-full shadow-lg ${style ? `ring-6 ${style.ring}` : 'ring-4 ring-white/20'}`}
      style={{ backgroundColor: AVATAR_COLORS[avatar.color], width: size, height: size, fontSize: size * 0.55 }}
    >
      {avatar.emoji}
      {style && (
        <span
          className={`absolute -right-1.5 -bottom-1.5 flex items-center justify-center rounded-full leading-none font-black text-white ${style.badge}`}
          style={{ width: mark, height: mark, fontSize: mark * 0.65 }}
        >
          {style.mark}
        </span>
      )}
    </div>
  )
}
