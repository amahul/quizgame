// npx tsx scripts/geo-images.ts <lang> "Article 1" "Article 2" …
//
// Drafts items for a "Var ligger det?" pack from Wikipedia articles: the place's
// photo and coordinates from Wikidata (falling back to the article's lead photo) and
// the photographer (or uploader) and license from Wikimedia Commons. Only freely
// licensed JPEG photos are kept. Prints JSON to paste into a pack; check every photo
// by eye (no signs or text giving the place away) and tidy up the author names.
const [lang, ...titles] = process.argv.slice(2)
if (!lang || titles.length === 0) {
  console.error('Usage: npx tsx scripts/geo-images.ts <sv|en> "Article" …')
  process.exit(1)
}

const HEADERS = { 'User-Agent': 'quizgame-content-script/0.1 (static party quiz)' }
const FREE = /^(CC0|Public domain|PD|CC BY(-SA)? [\d.]+)/i

async function api(host: string, params: Record<string, string>): Promise<any> {
  const url = `https://${host}/w/api.php?${new URLSearchParams({ format: 'json', formatversion: '2', ...params })}`
  const res = await fetch(url, { headers: HEADERS })
  if (!res.ok) throw new Error(`${res.status} from ${url}`)
  return res.json()
}

const stripHtml = (html: string) => html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()
const slug = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

const items: unknown[] = []
for (let i = 0; i < titles.length; i += 40) {
  const batch = titles.slice(i, i + 40)
  const wiki = await api(`${lang}.wikipedia.org`, {
    action: 'query',
    titles: batch.join('|'),
    prop: 'pageprops|pageimages',
    ppprop: 'wikibase_item',
    piprop: 'name',
    redirects: '1',
  })
  const pages: any[] = wiki.query.pages
  const qids = pages.map((p) => p.pageprops?.wikibase_item).filter(Boolean)
  const entities = qids.length ? (await api('www.wikidata.org', { action: 'wbgetentities', ids: qids.join('|'), props: 'claims' })).entities : {}

  // Wikidata's image (P18) is a curated photo; the article's lead image is the fallback.
  const fileFor = (page: any): string | undefined =>
    entities[page.pageprops?.wikibase_item]?.claims?.P18?.[0]?.mainsnak?.datavalue?.value ?? page.pageimage
  const files = pages.map(fileFor).filter(Boolean).map((f) => `File:${f}`)
  const commons = files.length
    ? await api('commons.wikimedia.org', {
        action: 'query',
        titles: files.join('|'),
        prop: 'imageinfo',
        iiprop: 'extmetadata|mime|user',
        iiextmetadatafilter: 'Artist|LicenseShortName',
      })
    : { query: { pages: [] } }
  const info = new Map<string, any>()
  for (const p of commons.query.pages ?? []) info.set(p.title.replace(/^File:/, '').replaceAll('_', ' '), p)

  for (const page of pages) {
    const why = (reason: string) => console.error(`skip ${page.title}: ${reason}`)
    if (page.missing) {
      why('no such article')
      continue
    }
    const coord = entities[page.pageprops?.wikibase_item]?.claims?.P625?.[0]?.mainsnak?.datavalue?.value
    if (!coord) {
      why('no coordinates on Wikidata')
      continue
    }
    const name: string | undefined = fileFor(page)?.replaceAll('_', ' ')
    if (!name) {
      why('no image')
      continue
    }
    if (/kollage|collage|montage|karta|map/i.test(name)) {
      why(`image ${name} looks like a collage or map`)
      continue
    }
    const ii = info.get(name)?.imageinfo?.[0]
    if (!ii) {
      why(`image ${name} is not on Commons`)
      continue
    }
    if (ii.mime !== 'image/jpeg') {
      why(`image is ${ii.mime}, not a photo`)
      continue
    }
    const license = ii.extmetadata?.LicenseShortName?.value ?? ''
    if (!FREE.test(license)) {
      why(`license "${license}"`)
      continue
    }
    items.push({
      id: slug(page.title),
      place: page.title,
      lat: Math.round(coord.latitude * 1e4) / 1e4,
      lng: Math.round(coord.longitude * 1e4) / 1e4,
      commonsFile: name,
      author: stripHtml(ii.extmetadata?.Artist?.value ?? '') || ii.user,
      license,
    })
  }
}
console.log(JSON.stringify(items, null, 2))
