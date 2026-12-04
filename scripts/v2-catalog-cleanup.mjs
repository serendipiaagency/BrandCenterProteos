#!/usr/bin/env node
// Catalog clean-up for the v2 database (never production). Re-runnable.
//
//   CLOUDFLARE_API_TOKEN=... node scripts/v2-catalog-cleanup.mjs --dry-run
//   CLOUDFLARE_API_TOKEN=... node scripts/v2-catalog-cleanup.mjs
//   CLOUDFLARE_API_TOKEN=... node scripts/v2-catalog-cleanup.mjs --undo   # restores the last run
//
// 1. Duplicates: the same file (same size, and same title or same file name)
//    uploaded several times, usually once per product line because the old
//    panel couldn't attach one material to several lines. One copy is kept
//    (the most downloaded); it gets every line and country of the others, so
//    nobody loses access. The other copies become drafts (hidden, reversible);
//    favourites and kits move to the copy that stays.
// 2. Same title, different file (versions, "opción 1/2", UE vs Global): the
//    title gets a short distinguishing suffix from the file name.
// 3. Materials without a category: category from keywords in title/file name.
// 4. Language: corrected when the title (or, failing that, the file name)
//    clearly says another language than the stored one.
// Every change is stored in v2_cleanup_log (with the previous values) so
// --undo can put it back.

const ACC = '31ed53ac2e7ebd095af5b7c407885124'
// v2 by default; production only with --production --confirm-production,
// as part of the go-live (docs/produccion/paso-a-produccion.md).
const PRODUCTION = process.argv.includes('--production')
if (PRODUCTION && !process.argv.includes('--confirm-production')) {
  console.error('Refusing to touch production without --confirm-production.')
  process.exit(1)
}
const V2 = PRODUCTION ? 'c601bc0d-52e3-4b45-bc22-1683580c7c7e' : 'fadbf73f-a6bd-4173-8c9e-c08ce0c892a9'
const token = process.env.CLOUDFLARE_API_TOKEN
if (!token) {
  console.error('CLOUDFLARE_API_TOKEN is not set')
  process.exit(1)
}
const dryRun = process.argv.includes('--dry-run')
const undo = process.argv.includes('--undo')

async function q(sql) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACC}/d1/database/${V2}/query`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ sql }),
    })
    const body = await res.json().catch(() => ({}))
    if (body.success) return body.result[0].results
    if (res.status === 429 || res.status >= 500) {
      await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)))
      continue
    }
    throw new Error(`${sql.slice(0, 140)} -> ${JSON.stringify(body.errors)}`)
  }
  throw new Error('D1 API kept failing: ' + sql.slice(0, 80))
}
const lit = (v) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`)
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
const words = (s) => ` ${norm(s).replace(/\.[a-z0-9]{1,5}$/, '').replace(/[^a-z0-9+]+/g, ' ').trim()} `

await q('CREATE TABLE IF NOT EXISTS v2_cleanup_log (id INTEGER PRIMARY KEY AUTOINCREMENT, ran_at TEXT NOT NULL, changes TEXT NOT NULL, undone_at TEXT)')

// ---------------- undo ----------------
if (undo) {
  const [last] = await q('SELECT id, changes FROM v2_cleanup_log WHERE undone_at IS NULL ORDER BY id DESC LIMIT 1')
  if (!last) {
    console.log('Nothing to undo.')
    process.exit(0)
  }
  const changes = JSON.parse(last.changes)
  for (const ch of changes.reverse()) {
    if (ch.type === 'field') await q(`UPDATE assets SET ${ch.field} = ${lit(ch.before)} WHERE id = ${ch.id}`)
    if (ch.type === 'lines') {
      await q(`DELETE FROM asset_brands WHERE asset_id = ${ch.id}`)
      if (ch.before.length) await q(`INSERT OR IGNORE INTO asset_brands (asset_id, brand_id) VALUES ${ch.before.map((b) => `(${ch.id}, ${b})`).join(',')}`)
    }
    if (ch.type === 'countries') {
      await q(`DELETE FROM asset_countries WHERE asset_id = ${ch.id}`)
      for (let i = 0; i < ch.before.length; i += 80) await q(`INSERT OR IGNORE INTO asset_countries (asset_id, country_code) VALUES ${ch.before.slice(i, i + 80).map((c) => `(${ch.id}, ${lit(c)})`).join(',')}`)
    }
    if (ch.type === 'favorite') await q(`UPDATE OR IGNORE user_favorites SET asset_id = ${ch.from} WHERE asset_id = ${ch.to} AND user_id = ${ch.user}`)
    if (ch.type === 'kit') await q(`UPDATE OR IGNORE kit_assets SET asset_id = ${ch.from} WHERE asset_id = ${ch.to} AND kit_id = ${ch.kit}`)
  }
  await q(`UPDATE v2_cleanup_log SET undone_at = datetime('now') WHERE id = ${last.id}`)
  console.log(`Undone run ${last.id} (${changes.length} changes).`)
  process.exit(0)
}

// ---------------- load ----------------
const [assets, links, countries, mts, downloads, favs, kitRows] = await Promise.all([
  q('SELECT id, title, original_filename, file_size, file_type, brand_id, material_type_id, language, status, region, created_at FROM assets ORDER BY id'),
  q('SELECT asset_id, brand_id FROM asset_brands'),
  q('SELECT asset_id, country_code FROM asset_countries'),
  q('SELECT id, name FROM material_types'),
  q("SELECT asset_id, COUNT(*) AS n FROM analytics_events WHERE event_type = 'download' GROUP BY asset_id"),
  q('SELECT user_id, asset_id FROM user_favorites').catch(() => []),
  q('SELECT kit_id, asset_id FROM kit_assets').catch(() => []),
])
const linesOf = new Map(assets.map((a) => [a.id, new Set(a.brand_id ? [a.brand_id] : [])]))
for (const l of links) linesOf.get(l.asset_id)?.add(l.brand_id)
const countriesOf = new Map(assets.map((a) => [a.id, new Set()]))
for (const c of countries) countriesOf.get(c.asset_id)?.add(c.country_code)
const dl = new Map(downloads.map((d) => [d.asset_id, d.n]))
const live = assets.filter((a) => a.status !== 'draft')
const changes = []
const report = { merged: [], renamed: [], categorized: [], language: [], versions: [] }

// Language markers in titles and file names (used by 1 and 4).
const LANG = [['ESP', ['es', 'esp', 'spa', 'espanol']], ['ENG', ['en', 'eng', 'english']], ['POR', ['pt', 'por', 'br', 'portugues']]]
function marker(text) {
  const w = words(text)
  let found = null
  let pos = -1
  for (const [code, tokens] of LANG) for (const t of tokens) {
    const i = w.lastIndexOf(` ${t} `)
    if (i > pos) {
      pos = i
      found = code
    }
  }
  return found
}

// ---------------- 1. duplicates ----------------
// Strip the upload timestamp some files carry ("1771585033741-") and copy
// counters ("(1)") before comparing file names.
const fileKey = (a) => norm(a.original_filename).replace(/^\d{10,}-/, '').replace(/\s*\(\d+\)(?=\.[a-z0-9]+$)/, '')
const parent = new Map(live.map((a) => [a.id, a.id]))
const find = (x) => (parent.get(x) === x ? x : (parent.set(x, find(parent.get(x))), parent.get(x)))
const union = (a, b) => parent.set(find(a), find(b))
for (let i = 0; i < live.length; i++) {
  for (let j = i + 1; j < live.length; j++) {
    const a = live[i]
    const b = live[j]
    if (!a.file_size || a.file_size !== b.file_size) continue
    if (norm(a.title) === norm(b.title) || fileKey(a) === fileKey(b)) union(a.id, b.id)
  }
}
const groups = new Map()
for (const a of live) {
  const root = find(a.id)
  groups.set(root, [...(groups.get(root) || []), a])
}
const drafted = new Set()
for (const group of groups.values()) {
  if (group.length < 2) continue
  // Keep the copy whose title doesn't contradict the file's language, then
  // the most downloaded one.
  const consistent = (a) => {
    const t = marker(a.title)
    const f = marker(a.original_filename)
    return !t || !f || t === f ? 1 : 0
  }
  group.sort((x, y) => consistent(y) - consistent(x) || (dl.get(y.id) || 0) - (dl.get(x.id) || 0) || x.id - y.id)
  const [keep, ...rest] = group
  const lines = new Set(linesOf.get(keep.id))
  const cs = new Set(countriesOf.get(keep.id))
  for (const r of rest) {
    linesOf.get(r.id).forEach((b) => lines.add(b))
    countriesOf.get(r.id).forEach((c) => cs.add(c))
  }
  if (lines.size !== linesOf.get(keep.id).size) changes.push({ type: 'lines', id: keep.id, before: [...linesOf.get(keep.id)], after: [...lines] })
  if (cs.size !== countriesOf.get(keep.id).size) changes.push({ type: 'countries', id: keep.id, before: [...countriesOf.get(keep.id)], after: [...cs] })
  for (const r of rest) {
    changes.push({ type: 'field', id: r.id, field: 'status', before: r.status, after: 'draft' })
    drafted.add(r.id)
    for (const f of favs.filter((f) => f.asset_id === r.id)) changes.push({ type: 'favorite', user: f.user_id, from: r.id, to: keep.id })
    for (const k of kitRows.filter((k) => k.asset_id === r.id)) changes.push({ type: 'kit', kit: k.kit_id, from: r.id, to: keep.id })
  }
  report.merged.push({ keep: keep.id, title: keep.title, drafts: rest.map((r) => r.id), lines: lines.size, countries: cs.size })
}

// ---------------- 2. same title, different file ----------------
const SUFFIX_RULES = [
  [/\bue\b|\beu\b/, 'UE'],
  [/\bglobal\b/, 'Global'],
  [/opcion 1/, 'opción 1'],
  [/opcion 2/, 'opción 2'],
  [/\b9 16\b/, '9:16'],
  [/horizontal/, 'horizontal'],
  [/vertical/, 'vertical'],
]
const byTitle = new Map()
for (const a of live.filter((x) => !drafted.has(x.id))) byTitle.set(norm(a.title), [...(byTitle.get(norm(a.title)) || []), a])
for (const same of byTitle.values()) {
  if (same.length < 2) continue
  const suffixes = same.map((a) => {
    const w = words(a.original_filename)
    return SUFFIX_RULES.find(([re]) => re.test(w))?.[1] || null
  })
  const distinct = new Set(suffixes.filter(Boolean))
  if (distinct.size === same.length) {
    same.forEach((a, i) => {
      const title = `${a.title.trim()} (${suffixes[i]})`
      changes.push({ type: 'field', id: a.id, field: 'title', before: a.title, after: title })
      report.renamed.push({ id: a.id, title })
    })
  } else {
    // Different files under one title and nothing in the names tells them
    // apart: most likely an old and a new version. Flagged, not changed.
    report.versions.push(same.map((a) => ({ id: a.id, title: a.title, file: a.original_filename, size: a.file_size, created: a.created_at?.slice(0, 10), downloads: dl.get(a.id) || 0 })))
  }
}

// ---------------- 3. categories ----------------
const CATEGORY_RULES = [
  [/\b(brand ?book|brandbook|guia de marca)\b/, 'brand_books'],
  [/\blogos?\b|\blogotipo/, 'logo'],
  [/\b(font|fonts|tipografia|typography)\b/, 'typography'],
  [/\bpackshots?\b/, 'packshots'],
  [/\b(clinical|clinico|estudios?|evidence|compendi\w*)\b/, 'medical'],
  [/\b(training|formacion|formativo)\b/, 'training'],
  [/\b(social media|redes sociales|instagram|reels?|stories)\b/, 'social'],
  [/\b(roll ?up|rollup|stand|photocall|feria|congreso)\b/, 'events'],
  [/\b(flyer|leaflet|bifold|trifold|diptico|triptico|sell ?sheet|sellsheet|catalogo|catalog|product sheet|fichas? ?producto|one ?page|brochure)\b/, 'sales_materials'],
]
const mtId = new Map(mts.map((m) => [m.name, m.id]))
for (const a of live.filter((x) => !x.material_type_id && !drafted.has(x.id))) {
  const w = words(`${a.title} ${a.original_filename}`)
  const hit = CATEGORY_RULES.find(([re]) => re.test(w))
  if (!hit || !mtId.get(hit[1])) continue
  changes.push({ type: 'field', id: a.id, field: 'material_type_id', before: null, after: mtId.get(hit[1]) })
  report.categorized.push({ id: a.id, title: a.title, category: hit[1] })
}

// ---------------- 4. language ----------------
for (const a of live.filter((x) => !drafted.has(x.id) && x.language && x.language !== 'MUL')) {
  // Skip bilingual titles ("ES y EN") and dubbed versions ("EN Ukranian").
  const w = words(a.title)
  const named = LANG.filter(([, tokens]) => tokens.some((t) => w.includes(` ${t} `))).length
  if (named > 1 || /ukran|ukrain|ucrani|russian|ruso/.test(w)) continue
  const fromTitle = marker(a.title)
  const fromFile = marker(a.original_filename)
  // Title and file name must not contradict each other.
  const said = fromTitle && fromFile && fromTitle !== fromFile ? null : fromTitle || fromFile
  const stored = a.language === 'BRA' ? 'POR' : a.language
  if (said && said !== stored) {
    changes.push({ type: 'field', id: a.id, field: 'language', before: a.language, after: said })
    report.language.push({ id: a.id, title: a.title, from: a.language, to: said })
  }
}

// ---------------- report ----------------
console.log(`Duplicates merged: ${report.merged.length} groups, ${report.merged.reduce((s, g) => s + g.drafts.length, 0)} copies to draft`)
report.merged.forEach((g) => console.log(`  keep ${g.keep} "${g.title}" (${g.lines} lines, ${g.countries} countries) · drafts ${g.drafts.join(', ')}`))
console.log(`Titles made distinct: ${report.renamed.length}`)
report.renamed.forEach((r) => console.log(`  ${r.id} → "${r.title}"`))
console.log(`Same title, different files (to review, unchanged): ${report.versions.length}`)
report.versions.forEach((v) => console.log('  ' + v.map((x) => `${x.id} ${x.size}B ${x.created} dl${x.downloads}`).join('  |  ') + `  "${v[0].title}"`))
console.log(`Categories assigned: ${report.categorized.length}`)
report.categorized.forEach((r) => console.log(`  ${r.id} "${r.title}" → ${r.category}`))
console.log(`Languages corrected: ${report.language.length}`)
report.language.forEach((r) => console.log(`  ${r.id} "${r.title}" ${r.from} → ${r.to}`))

if (dryRun) {
  console.log('Dry run: nothing written.')
  process.exit(0)
}

// ---------------- write ----------------
for (const ch of changes) {
  if (ch.type === 'field') await q(`UPDATE assets SET ${ch.field} = ${lit(ch.after)}, updated_at = datetime('now') WHERE id = ${ch.id}`)
  if (ch.type === 'lines') {
    await q(`DELETE FROM asset_brands WHERE asset_id = ${ch.id}`)
    await q(`INSERT OR IGNORE INTO asset_brands (asset_id, brand_id) VALUES ${ch.after.map((b) => `(${ch.id}, ${b})`).join(',')}`)
  }
  if (ch.type === 'countries') {
    await q(`DELETE FROM asset_countries WHERE asset_id = ${ch.id}`)
    for (let i = 0; i < ch.after.length; i += 80) await q(`INSERT OR IGNORE INTO asset_countries (asset_id, country_code) VALUES ${ch.after.slice(i, i + 80).map((c) => `(${ch.id}, ${lit(c)})`).join(',')}`)
  }
  if (ch.type === 'favorite') await q(`UPDATE OR IGNORE user_favorites SET asset_id = ${ch.to} WHERE asset_id = ${ch.from} AND user_id = ${ch.user}`)
  if (ch.type === 'kit') await q(`UPDATE OR IGNORE kit_assets SET asset_id = ${ch.to} WHERE asset_id = ${ch.from} AND kit_id = ${ch.kit}`)
}
await q(`INSERT INTO v2_cleanup_log (ran_at, changes) VALUES (datetime('now'), ${lit(JSON.stringify(changes))})`)
console.log(`Written: ${changes.length} changes (undo with --undo).`)
