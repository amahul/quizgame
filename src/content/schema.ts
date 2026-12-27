// The content pack format, as Zod schemas (runtime validation) with the TypeScript
// types inferred from them. One pack = one JSON file anywhere under src/content.
import { z } from 'zod'
import { MAP_IDS, type MapId } from '../rounds/geo/geo'
import { MAX_ANSWERS } from '../rounds/survey/logic'

export const REGIONS = ['sverige', 'internationellt', 'blandat'] as const
export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const
export const LANGUAGES = ['sv', 'en'] as const

export type Region = (typeof REGIONS)[number]
export type Difficulty = (typeof DIFFICULTIES)[number]

const text = z.string().trim().min(1)
const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'ids are lowercase-with-dashes')

/** Fields every item has. Region and difficulty override the pack's when set. */
const itemBase = {
  id,
  region: z.enum(REGIONS).optional(),
  difficulty: z.enum(DIFFICULTIES).optional(),
  /** Set when a fact still needs a human check. */
  verify: z.boolean().optional(),
}

export const triviaItemSchema = z
  .object({
    ...itemBase,
    question: text,
    options: z.array(text).min(2).max(4),
    correct: z.number().int().min(0),
    category: text.optional(),
    fact: text.optional(),
  })
  .refine((q) => q.correct < q.options.length, { message: 'correct must point at an option', path: ['correct'] })
  .refine((q) => new Set(q.options.map((o) => o.toLowerCase())).size === q.options.length, {
    message: 'options must be unique',
    path: ['options'],
  })

export const passItemSchema = z.object({
  ...itemBase,
  category: text,
  question: text,
  /** Accepted answers; the first is shown on reveal. */
  answers: z.array(text).min(1),
  fact: text.optional(),
})

export const surveyItemSchema = z.object({
  ...itemBase,
  question: text,
  /** The board, most common answer first. The order decides the points. */
  answers: z.array(z.object({ text, aliases: z.array(text).optional() })).min(4).max(MAX_ANSWERS),
})

export const flagItemSchema = z.object({
  ...itemBase,
  country: text,
  /** Names the image: src/rounds/flags/images/<code>.svg. */
  code: z.string().regex(/^[a-z]{2}$/, 'two-letter country code'),
  /** Other names, and countries with an identical flag: never used as wrong options. */
  aliases: z.array(text).optional(),
})

export const celebItemSchema = z.object({
  ...itemBase,
  name: text,
  /** Other accepted answers, e.g. a first name or surname that is enough. */
  aliases: z.array(text).optional(),
  /** Shown from the start, e.g. "Artist". */
  category: text,
  /** A freely licensed photo on Wikimedia Commons. */
  commonsFile: text,
  author: text,
  license: text,
})

export const closestItemSchema = z.object({
  ...itemBase,
  question: text,
  answer: z.number().finite(),
  /** Shown after numbers, e.g. "km" or "%". */
  unit: text.optional(),
  /** The answer is a year: printed without a thousands separator. */
  year: z.boolean().optional(),
  category: text.optional(),
  fact: text.optional(),
})

export const lettersItemSchema = z.object({
  ...itemBase,
  prompt: text,
  answer: text.refine((a) => /[\p{L}\p{N}]/u.test(a), 'answer needs at least one letter'),
  aliases: z.array(text).optional(),
  /** Overrides the pack theme, e.g. in mixed packs. */
  theme: text.optional(),
})

export const musicItemSchema = z
  .object({
    ...itemBase,
    artist: text,
    title: text,
    year: z.number().int().min(1900).max(2100).optional(),
    deezerId: z.number().int().positive().optional(),
    search: text.optional(),
    artistAliases: z.array(text).optional(),
    titleAliases: z.array(text).optional(),
  })
  .refine((t) => t.deezerId !== undefined || t.search !== undefined, {
    message: 'needs a deezerId or a search string',
  })

export const geoItemSchema = z
  .object({
    ...itemBase,
    /** The place's name, shown on the reveal. */
    place: text,
    /** Where the photo was taken. */
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    /** A file name on Wikimedia Commons, e.g. "Kalmar slott frontal.jpg". */
    commonsFile: text.optional(),
    /** Or any other image address, e.g. a file under public/. */
    imageUrl: text.optional(),
    /** Photographer and license, shown under the photo. Required for Commons photos. */
    author: text.optional(),
    license: text.optional(),
    /** Optional nudge shown with the photo, e.g. "En borg". */
    hint: text.optional(),
    fact: text.optional(),
  })
  .refine((g) => (g.commonsFile === undefined) !== (g.imageUrl === undefined), {
    message: 'needs exactly one of commonsFile and imageUrl',
  })
  .refine((g) => g.commonsFile === undefined || (g.author !== undefined && g.license !== undefined), {
    message: 'Commons photos need author and license',
  })

const packBase = {
  id,
  name: text,
  language: z.enum(LANGUAGES),
  region: z.enum(REGIONS),
  difficulty: z.enum(DIFFICULTIES),
  description: text.optional(),
}

export const packSchema = z.discriminatedUnion('roundType', [
  z.object({ ...packBase, roundType: z.literal('trivia'), items: z.array(triviaItemSchema).min(1) }),
  z.object({ ...packBase, roundType: z.literal('closest'), items: z.array(closestItemSchema).min(1) }),
  z.object({ ...packBase, roundType: z.literal('pass'), items: z.array(passItemSchema).min(1) }),
  z.object({ ...packBase, roundType: z.literal('flags'), items: z.array(flagItemSchema).min(1) }),
  z.object({ ...packBase, roundType: z.literal('celebs'), items: z.array(celebItemSchema).min(1) }),
  z.object({ ...packBase, roundType: z.literal('survey'), items: z.array(surveyItemSchema).min(1) }),
  z.object({
    ...packBase,
    roundType: z.literal('letters'),
    /** Which letters round the pack is for: "Gissa ordspråket" or "Gissa ordet – teman". */
    variant: z.enum(['proverbs', 'themes']),
    theme: text,
    items: z.array(lettersItemSchema).min(1),
  }),
  z.object({ ...packBase, roundType: z.literal('music'), items: z.array(musicItemSchema).min(1) }),
  z.object({
    ...packBase,
    roundType: z.literal('geo'),
    /** Which map the players pin on. */
    map: z.enum(MAP_IDS as [MapId, ...MapId[]]),
    items: z.array(geoItemSchema).min(1),
  }),
])

export type Pack = z.infer<typeof packSchema>
export type PackRoundType = Pack['roundType']
export type TriviaItem = z.infer<typeof triviaItemSchema>
export type ClosestItem = z.infer<typeof closestItemSchema>
export type PassItem = z.infer<typeof passItemSchema>
export type FlagPackItem = z.infer<typeof flagItemSchema>
export type CelebPackItem = z.infer<typeof celebItemSchema>
export type SurveyItem = z.infer<typeof surveyItemSchema>
export type LettersPackItem = z.infer<typeof lettersItemSchema>
export type MusicItem = z.infer<typeof musicItemSchema>
export type GeoItem = z.infer<typeof geoItemSchema>
export type PackItem = Pack['items'][number]
