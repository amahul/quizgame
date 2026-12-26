// Registry of round types. To add one: create src/rounds/<type>/logic.ts implementing
// RoundDefinition, then add it to every union below and to ROUNDS.
import type { RoundDefinition } from '../game/round'
import { celebs, type CelebsAction, type CelebsIntent, type CelebsSetup, type CelebsState, type CelebsView } from './celebs/logic'
import {
  closest,
  type ClosestAction,
  type ClosestIntent,
  type ClosestSetup,
  type ClosestState,
  type ClosestView,
} from './closest/logic'
import {
  letters,
  type LettersAction,
  type LettersIntent,
  type LettersSetup,
  type LettersState,
  type LettersView,
} from './letters/logic'
import {
  musicBuzzer,
  type MusicBuzzerAction,
  type MusicBuzzerIntent,
  type MusicBuzzerSetup,
  type MusicBuzzerState,
  type MusicBuzzerView,
} from './music-buzzer/logic'
import {
  musicRace,
  type MusicRaceAction,
  type MusicRaceIntent,
  type MusicRaceSetup,
  type MusicRaceState,
  type MusicRaceView,
} from './music-race/logic'
import { flags, type FlagsAction, type FlagsIntent, type FlagsSetup, type FlagsState, type FlagsView } from './flags/logic'
import { geo, type GeoAction, type GeoIntent, type GeoSetup, type GeoState, type GeoView } from './geo/logic'
import { pass, type PassAction, type PassIntent, type PassSetup, type PassState, type PassView } from './pass/logic'
import {
  survey,
  type SurveyAction,
  type SurveyIntent,
  type SurveySetup,
  type SurveyState,
  type SurveyView,
} from './survey/logic'
import {
  trivia,
  type TriviaAction,
  type TriviaIntent,
  type TriviaSetup,
  type TriviaState,
  type TriviaView,
} from './trivia/logic'

export type RoundType = 'trivia' | 'closest' | 'geo' | 'flags' | 'celebs' | 'pass' | 'survey' | 'letters' | 'musicRace' | 'musicBuzzer'

/**
 * Which title and rules to show for a round (keys of `strings.rounds`). One round
 * type can appear under different names, e.g. letters as proverbs or themes.
 */
export type RoundTitleKey =
  | 'trivia'
  | 'closest'
  | 'geo'
  | 'flags'
  | 'celebs'
  | 'pass'
  | 'survey'
  | 'proverbs'
  | 'themes'
  | 'musicRace'
  | 'musicBuzzer'

export type RoundSetup = { titleKey: RoundTitleKey } & (
  | ({ type: 'trivia' } & TriviaSetup)
  | ({ type: 'closest' } & ClosestSetup)
  | ({ type: 'geo' } & GeoSetup)
  | ({ type: 'flags' } & FlagsSetup)
  | ({ type: 'celebs' } & CelebsSetup)
  | ({ type: 'pass' } & PassSetup)
  | ({ type: 'survey' } & SurveySetup)
  | ({ type: 'letters' } & LettersSetup)
  | ({ type: 'musicRace' } & MusicRaceSetup)
  | ({ type: 'musicBuzzer' } & MusicBuzzerSetup)
)

export type ActiveRound =
  | { type: 'trivia'; state: TriviaState }
  | { type: 'closest'; state: ClosestState }
  | { type: 'geo'; state: GeoState }
  | { type: 'flags'; state: FlagsState }
  | { type: 'celebs'; state: CelebsState }
  | { type: 'pass'; state: PassState }
  | { type: 'survey'; state: SurveyState }
  | { type: 'letters'; state: LettersState }
  | { type: 'musicRace'; state: MusicRaceState }
  | { type: 'musicBuzzer'; state: MusicBuzzerState }
export type RoundIntent = TriviaIntent | ClosestIntent | GeoIntent | FlagsIntent | CelebsIntent | PassIntent | SurveyIntent | LettersIntent | MusicRaceIntent | MusicBuzzerIntent
export type RoundAction = TriviaAction | ClosestAction | GeoAction | FlagsAction | CelebsAction | PassAction | SurveyAction | LettersAction | MusicRaceAction | MusicBuzzerAction
export type RoundView = TriviaView | ClosestView | GeoView | FlagsView | CelebsView | PassView | SurveyView | LettersView | MusicRaceView | MusicBuzzerView

// Each entry has its own type parameters; the engine treats them uniformly and
// relies on ActiveRound.type to pair a state with the definition that made it.
export type AnyRound = RoundDefinition<any, any, any, any, any>

export const ROUNDS: Record<RoundType, AnyRound> = { trivia, closest, geo, flags, celebs, pass, survey, letters, musicRace, musicBuzzer }
