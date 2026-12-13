import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = process.cwd()
const OUT = join(ROOT, 'docs', 'tutorials')
const PAGES = [1, 2, 3, 4, 5, 6, 7]
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; FiniteHSR tutorial sync)' }

const sleep = (ms) => new Promise(r => setTimeout(r, ms))

function decodeEntities(s) {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
}

function stripHtml(s) {
  const withLayout = s.replace(
    /\{LAYOUT_MOBILE#([^{}]*)\}\{LAYOUT_CONTROLLER#([^{}]*)\}\{LAYOUT_KEYBOARD#([^{}]*)\}(?:\{LAYOUT_CONTROLLER_PS#([^{}]*)\})?/g,
    (_, mobile, controller, keyboard, ps) => keyboard || ps || controller || mobile || '',
  )
  return decodeEntities(withLayout.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
}

function safeName(s) {
  return s
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[. ]+$/g, '')
    .trim()
    .slice(0, 140) || 'Tutorial'
}

function imageUrls(card) {
  const urls = []
  for (const m of card.matchAll(/<img\b[^>]*>/gi)) {
    const tag = m[0]
    const raw = tag.match(/\bdata-src="([^"]+)"/i)?.[1] ?? tag.match(/\bsrc="([^"]+)"/i)?.[1]
    if (!raw || raw.startsWith('data:')) continue
    const url = decodeEntities(raw)
    if (!url || urls.includes(url)) continue
    urls.push(url)
  }
  return urls
}

async function download(url, file) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { headers: UA })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const buf = Buffer.from(await res.arrayBuffer())
      if (buf.length < 64) throw new Error('short body')
      writeFileSync(file, buf)
      return true
    } catch (e) {
      if (attempt === 2) {
        console.error(`  !! ${url}: ${e.message}`)
        return false
      }
      await sleep(250 * (attempt + 1))
    }
  }
  return false
}

const seen = new Set()
let count = 0
let images = 0
let failures = 0

for (const page of PAGES) {
  const res = await fetch(`https://alioth.wiki/en/sr/tutorial?page=${page}`, { headers: UA })
  if (!res.ok) { console.error(`page ${page}: HTTP ${res.status}`); continue }
  const html = await res.text()
  const cards = html.split('<div data-slot="root"').slice(1).filter(c => /<h2[^>]*>/.test(c))
  console.log(`page ${page}: ${cards.length} cards`)

  for (const card of cards) {
    const title = stripHtml(card.match(/<h2[^>]*>([\s\S]*?)<\/h2>/)?.[1] ?? '')
    if (!title) continue
    let dirName = safeName(title)
    let n = 2
    while (seen.has(dirName.toLowerCase())) {
      dirName = `${safeName(title)} (${n++})`
    }
    seen.add(dirName.toLowerCase())

    const paragraphs = [...card.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
      .map(m => stripHtml(m[1]))
      .filter(Boolean)
    const listItems = [...card.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)]
      .map(m => stripHtml(m[1]))
      .filter(Boolean)

    const dir = join(OUT, dirName)
    mkdirSync(dir, { recursive: true })

    const urls = imageUrls(card)
    const saved = []
    for (let i = 0; i < urls.length; i++) {
      const url = urls[i]
      const base = decodeURIComponent((url.split('?')[0].split('/').pop() ?? `image_${i + 1}.png`))
      const ext = /\.(png|webp|jpg|jpeg|gif)$/i.exec(base)?.[1]?.toLowerCase() ?? 'png'
      const file = `${String(i + 1).padStart(2, '0')}_${safeName(base.replace(/\.[^.]+$/, ''))}.${ext}`
      if (await download(url, join(dir, file))) {
        saved.push(file)
        images++
      } else failures++
    }

    const lines = [`# ${title}`, '', `Source: https://alioth.wiki/en/sr/tutorial?page=${page}`, '']
    lines.push(...(paragraphs.length ? paragraphs : listItems).flatMap(p => [p, '']))
    if (saved.length) {
      lines.push('Images:')
      for (const f of saved) lines.push(`- ${f}`)
      lines.push('')
    }
    writeFileSync(join(dir, `${dirName}.txt`), lines.join('\n'), 'utf8')
    count++
    console.log(`  ${dirName} (${paragraphs.length} paragraphs, ${saved.length} images)`)
  }
  await sleep(150)
}

console.log(`done: ${count} tutorials, ${images} images, ${failures} failed downloads`)
