import { strings } from '../../i18n'
import { usePlayerStore } from '../../player/playerStore'
import { GuessForm } from '../../ui/GuessForm'
import { GuessResult, GuessSent } from '../../ui/GuessRace'
import { MAX_GUESS_LENGTH, type FlagsView } from './logic'

export function FlagsPhone({ view }: { view: FlagsView }) {
  const send = usePlayerStore((s) => s.send)
  if (view.kind === 'flags-result') return <GuessResult status={view.status} points={view.points} answer={view.answer} />
  if (view.status !== 'open') return <GuessSent status={view.status} points={view.points} />
  return (
    <GuessForm
      key={view.questionIndex}
      heading={strings.phone.flags.which}
      placeholder={strings.phone.flags.placeholder}
      maxLength={MAX_GUESS_LENGTH}
      onGuess={(text) => send({ type: 'flags-guess', questionIndex: view.questionIndex, text })}
    />
  )
}
