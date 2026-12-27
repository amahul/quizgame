import { describe, expect, it } from 'vitest'
import { validatePacks, type RawPack } from './validate'
import { findLookalikes, isRightCeleb } from '../rounds/celebs/logic'
import { flagUrl } from '../rounds/flags/images'
import { LOOKS } from '../rounds/flags/looks'
import { matchesArtist, matchesTitle, shortName } from '../rounds/music/track'

const modules = import.meta.glob('./**/*.json', { eager: true, import: 'default' })
const real = validatePacks(Object.entries(modules).map(([source, data]) => ({ source, data })))

const triviaPack = (id: string, items: unknown[]) => ({
  id,
  name: id,
  roundType: 'trivia',
  language: 'sv',
  region: 'sverige',
  difficulty: 'easy',
  items,
})
const q = (id: string, question: string, extra: object = {}) => ({
  id,
  question,
  options: ['a', 'b', 'c', 'd'],
  correct: 0,
  ...extra,
})
const run = (...packs: object[]): ReturnType<typeof validatePacks> =>
  validatePacks(packs.map((data, i): RawPack => ({ source: `p${i}.json`, data })))

describe('the bundled content', () => {
  it('is valid', () => {
    expect(real.errors).toEqual([])
  })

  it('has the promised amounts', () => {
    const count = (pred: (p: (typeof real.packs)[number]) => boolean) =>
      real.packs.filter(pred).reduce((n, p) => n + p.items.length, 0)
    expect(count((p) => p.roundType === 'trivia')).toBeGreaterThanOrEqual(60)
    expect(count((p) => p.roundType === 'pass')).toBeGreaterThanOrEqual(40)
    expect(count((p) => p.roundType === 'letters' && p.variant === 'proverbs')).toBeGreaterThanOrEqual(40)
    expect(count((p) => p.roundType === 'music')).toBeGreaterThanOrEqual(40)
    expect(count((p) => p.roundType === 'geo' && p.map === 'sverige')).toBeGreaterThanOrEqual(25)
    expect(count((p) => p.roundType === 'geo' && p.map === 'europa')).toBeGreaterThanOrEqual(25)
    expect(count((p) => p.roundType === 'geo' && p.map === 'varlden')).toBeGreaterThanOrEqual(40)
    for (const [id, min] of [['tema-yrken', 25], ['tema-artister', 25], ['tema-stader', 25], ['tema-filmcitat', 20]] as const) {
      expect(real.packs.find((p) => p.id === id)?.items.length).toBeGreaterThanOrEqual(min)
    }
  })

  it('accepts every song and artist typed without special characters or parentheses', () => {
    const plain = (text: string) => shortName(text).replace(/[^\p{L}\p{N} ]/gu, '')
    for (const item of real.packs.flatMap((p) => (p.roundType === 'music' ? p.items : []))) {
      const track = { id: item.id, artist: item.artist, title: item.title, source: { kind: 'deezer' } as const }
      expect(matchesTitle(plain(item.title), track), item.title).toBe(true)
      expect(matchesArtist(plain(item.artist), track), item.artist).toBe(true)
    }
  })

  it('has an image and a look for every flag, and every country once', () => {
    const items = real.packs.flatMap((p) => (p.roundType === 'flags' ? p.items : []))
    expect(items.length).toBeGreaterThanOrEqual(50)
    for (const item of items) {
      expect(flagUrl(item.code), item.code).toBeDefined()
      expect(LOOKS[item.code], item.code).toBeDefined()
    }
    const names = items.flatMap((item) => [item.country, ...(item.aliases ?? [])])
    expect(new Set(names).size).toBe(names.length)
  })

  it('has plenty of celebrities, Swedish ones too, and accepts no answer for two of them', () => {
    const items = real.packs.flatMap((p) => (p.roundType === 'celebs' ? p.items.map((i) => ({ ...i, region: i.region ?? p.region })) : []))
    expect(items.filter((i) => i.region === 'sverige').length).toBeGreaterThanOrEqual(40)
    expect(items.filter((i) => i.region === 'internationellt').length).toBeGreaterThanOrEqual(50)
    const withLookalikes = items.map((i) => ({ ...i, lookalikes: findLookalikes(i, items) }))
    for (const item of items) {
      for (const name of [item.name, ...(item.aliases ?? [])]) {
        expect(withLookalikes.filter((other) => isRightCeleb(name, other)).map((i) => i.id), name).toEqual([item.id])
      }
    }
  })

  it('has plenty of trivia about both Sweden and the world, and passes across 8+ categories', () => {
    const trivia = real.packs.filter((p) => p.roundType === 'trivia')
    const swedish = trivia.flatMap((p) => p.items.filter((i) => (i.region ?? p.region) === 'sverige'))
    const total = trivia.reduce((n, p) => n + p.items.length, 0)
    expect(swedish.length).toBeGreaterThanOrEqual(30)
    expect(total - swedish.length).toBeGreaterThanOrEqual(30)
    const categories = new Set(real.packs.flatMap((p) => (p.roundType === 'pass' ? p.items.map((i) => i.category) : [])))
    expect(categories.size).toBeGreaterThanOrEqual(8)
  })
})

const geoPack = (items: unknown[]) => ({
  id: 'geo',
  name: 'Geo',
  roundType: 'geo',
  map: 'sverige',
  language: 'sv',
  region: 'sverige',
  difficulty: 'easy',
  items,
})
const place = (id: string, extra: object = {}) => ({
  id,
  place: 'Kalmar slott',
  lat: 56.66,
  lng: 16.36,
  commonsFile: `${id}.jpg`,
  author: 'Fotograf',
  license: 'CC BY 4.0',
  ...extra,
})

describe('geo packs', () => {
  it('accepts a good pack, with a Commons photo or an own image', () => {
    expect(run(geoPack([place('a'), place('b', { commonsFile: undefined, author: undefined, license: undefined, imageUrl: './b.jpg' })])).errors).toEqual([])
  })

  it('needs exactly one image source, and credits for Commons photos', () => {
    expect(run(geoPack([place('a', { imageUrl: './a.jpg' })])).errors).toHaveLength(1)
    expect(run(geoPack([place('a', { commonsFile: undefined })])).errors).toHaveLength(1)
    expect(run(geoPack([place('a', { author: undefined })])).errors).toHaveLength(1)
  })

  it('flags places outside the map and the same photo twice', () => {
    expect(run(geoPack([place('a', { lat: 48.86, lng: 2.29 })])).errors[0]).toMatch(/outside the sverige map/)
    expect(run(geoPack([place('a'), place('b', { commonsFile: 'a.jpg' })])).errors[0]).toMatch(/duplicates/)
  })
})

describe('survey packs', () => {
  const surveyPack = (answers: unknown[]) => ({ ...triviaPack('s', []), roundType: 'survey', items: [{ id: 'x', question: 'Fråga?', answers }] })
  const good = [{ text: 'Hund' }, { text: 'Katt' }, { text: 'Kanin' }, { text: 'Fisk' }]

  it('accepts a good pack and needs four to eight answers', () => {
    expect(run(surveyPack(good)).errors).toEqual([])
    expect(run(surveyPack(good.slice(1))).errors).toHaveLength(1)
  })

  it('flags an alias that points at two answers', () => {
    expect(run(surveyPack([...good, { text: 'Valp', aliases: ['hund'] }])).errors[0]).toMatch(/listed twice/)
  })
})

describe('validatePacks', () => {
  it('accepts a good pack', () => {
    const report = run(triviaPack('ok', [q('one', 'Fråga?')]))
    expect(report.errors).toEqual([])
    expect(report.packs).toHaveLength(1)
  })

  it('reports schema problems with their path', () => {
    const report = run(triviaPack('bad', [q('one', 'Fråga?', { correct: 7 })]), { id: 'Bad Id!', roundType: 'quiz' })
    expect(report.errors.some((e) => e.includes('items.0.correct'))).toBe(true)
    expect(report.errors.some((e) => e.startsWith('p1.json'))).toBe(true)
    expect(report.packs).toHaveLength(0)
  })

  it('rejects duplicate options and missing music sources', () => {
    const dupOptions = run(triviaPack('t', [q('one', 'Fråga?', { options: ['Ja', 'ja', 'Nej'] })]))
    expect(dupOptions.errors.some((e) => e.includes('unique'))).toBe(true)
    const music = run({ ...triviaPack('m', []), roundType: 'music', items: [{ id: 'x', artist: 'A', title: 'T' }] })
    expect(music.errors.some((e) => e.includes('deezerId or a search'))).toBe(true)
  })

  it('flags duplicate pack ids, item ids and questions', () => {
    const report = run(
      triviaPack('same', [q('one', 'Vilken färg har himlen?'), q('one', 'Annan fråga?')]),
      triviaPack('same', [q('two', 'vilken färg har HIMLEN')]),
    )
    expect(report.errors.some((e) => e.includes('pack id "same"'))).toBe(true)
    expect(report.errors.some((e) => e.includes('duplicate item id "one"'))).toBe(true)
    expect(report.errors.some((e) => e.includes('duplicates same/one'))).toBe(true)
  })

  it('lists items that need verification and warns about short option lists', () => {
    const report = run(triviaPack('v', [q('one', 'Fråga?', { verify: true, options: ['a', 'b'] })]))
    expect(report.needsVerification).toEqual(['v/one'])
    expect(report.warnings).toHaveLength(1)
  })
})
