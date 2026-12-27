import { strings } from '../../i18n'
import { usePlayerStore } from '../../player/playerStore'
import { PhoneCountdown } from '../../ui/Countdown'
import { GuessForm } from '../../ui/GuessForm'
import { GuessResult, GuessSent } from '../../ui/GuessRace'
import { MAX_GUESS_LENGTH, type CelebsView } from './logic'

export function CelebsPhone({ view }: { view: CelebsView }) {
  const send = usePlayerStore((s) => s.send)
  if (view.kind === 'celebs-result') return <GuessResult status={view.status} points={view.points} answer={view.answer} />
  if (view.status !== 'open') return <GuessSent status={view.status} points={view.points} />
  return (
    <div className="flex flex-1 flex-col gap-2">
      <p className="text-center text-sm tracking-widest text-fuchsia-200 uppercase">{view.category}</p>
      <PhoneCountdown msLeft={view.msLeft} />
      <GuessForm
        key={view.questionIndex}
        heading={strings.phone.celebs.who}
        placeholder={strings.phone.celebs.placeholder}
        maxLength={MAX_GUESS_LENGTH}
        onGuess={(text) => send({ type: 'celebs-guess', questionIndex: view.questionIndex, text })}
      />
    </div>
  )
}
