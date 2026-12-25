import { GuessResult, GuessSent } from '../../ui/GuessRace'
import type { LettersView } from './logic'
import { TileInput } from './TileInput'

export function LettersPhone({ view }: { view: LettersView }) {
  if (view.kind === 'letters-result') return <GuessResult status={view.status} points={view.points} answer={view.answer} />

  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="text-center">
        <p className="text-sm tracking-widest text-fuchsia-200 uppercase">{view.theme}</p>
        <p className="text-2xl font-bold">{view.prompt}</p>
      </div>
      {view.status === 'open' && (
        <TileInput key={view.questionIndex} questionIndex={view.questionIndex} board={view.board} digits={view.digits} />
      )}
      {view.status !== 'open' && <GuessSent status={view.status} points={view.points} />}
    </div>
  )
}
