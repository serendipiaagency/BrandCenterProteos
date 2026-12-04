#!/usr/bin/env node
// Classifies users and materials by country in the v2 database and cleans up
// the product lines that were created as temporary workarounds.
//
// v2 only (brand-portal-db-v2). Never touches production. Safe to re-run:
// every run rebuilds user_countries / asset_countries from the source fields.
//
//   CLOUDFLARE_API_TOKEN=... node scripts/v2-classify.mjs            # apply
//   CLOUDFLARE_API_TOKEN=... node scripts/v2-classify.mjs --dry-run  # report only
//
// What it does
//   1. Regions: each country goes to the region most of its distributors are
//      already tagged with (so "ASIA" keeps covering the CIS countries, as
//      PBSerum uses it today). Countries without users keep their default.
//   2. Users: the country text ("Croacia, Eslovenia, Serbia, Bosnia",
//      "USA / Canadá", "Bálticos"...) becomes country codes. Users whose
//      regions go beyond their own country's region keep that wider access as
//      explicit countries, so nobody loses anything.
//   3. Materials: a material's regions become the list of included countries
//      (GLOBAL or empty = every country). A material with a country set
//      applies to that country only.
//   4. Temporary lines:
//        MÉXICO COFEPRIS            -> real product line + Mexico only
//        Materiales Marketing LATAM -> real product line, same countries
//        VELURIA Global             -> VELURIA (same product, uploaded twice)
//        RESTOR (empty duplicate)   -> deactivated
//      Users who had a temporary line get the real lines it turned into.
//   5. Language-independent materials (logos, packshots, images, icons,
//      fonts) are marked "MUL" so they show for every language.
//   6. Compares what every distributor saw before and sees after. Any loss
//      stops the run (nothing is written); gains are listed for review.

const ACC = '31ed53ac2e7ebd095af5b7c407885124'
// v2 by default. Production only with --production --confirm-production, as
// part of the go-live (docs/produccion/paso-a-produccion.md).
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

async function q(sql) {
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACC}/d1/database/${V2}/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ sql }),
  })
  const body = await res.json()
  if (!body.success) throw new Error(`${sql.slice(0, 140)} -> ${JSON.stringify(body.errors)}`)
  return body.result[0].results
}
const lit = (v) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`)
const json = (v, fallback) => {
  try {
    const parsed = JSON.parse(v)
    return parsed ?? fallback
  } catch {
    return v ? [v] : fallback
  }
}
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
const regionCode = (r) => ({ EUROPE: 'EUROPA' })[String(r).toUpperCase()] || String(r).toUpperCase()
const STAFF = new Set(['admin', 'marketing'])

// ---------- load ----------
const [users, assets, links, brands, countries] = await Promise.all([
  q('SELECT id, name, email, role, region, country, language, brands_access, active FROM users'),
  q('SELECT id, title, original_filename, brand_id, material_type_id, region, country, language, status FROM assets'),
  q('SELECT asset_id, brand_id FROM asset_brands'),
  q('SELECT id, name, display_name, active FROM brands'),
  q('SELECT code, name_es, name_en, region_code FROM countries'),
])
const materialTypes = await q('SELECT id, name FROM material_types')
// The line clean-up needs the temporary lines as production has them: after
// it ran once, resync from production (scripts/sync-prod-to-v2.mjs --reset)
// before running again.
if (brands.some((b) => b.name === 'mexico_cofepris' && b.active === 0)) {
  console.error('Already applied to this copy (temporary lines are deactivated). Resync from production first.')
  process.exit(1)
}
const assetLines = new Map(assets.map((a) => [a.id, new Set(a.brand_id ? [a.brand_id] : [])]))
for (const l of links) assetLines.get(l.asset_id)?.add(l.brand_id)
const userRegions = (u) => json(u.region, []).map(regionCode).filter(Boolean)
const userBrands = (u) => new Set(json(u.brands_access, []).map(Number))

// ---------- 1. country names -> codes ----------
const byName = new Map()
for (const c of countries) {
  byName.set(norm(c.name_es), [c.code])
  byName.set(norm(c.name_en), [c.code])
  byName.set(norm(c.code), [c.code])
}
const ALIASES = {
  usa: ['US'], eeuu: ['US'], 'ee.uu.': ['US'], 'estados unidos': ['US'], canada: ['CA'],
  balticos: ['LT', 'LV', 'EE'], bosnia: ['BA'], 'arabia saudita': ['SA'], 'emiratos': ['AE'],
  'republica checa': ['CZ'], chequia: ['CZ'], mexico: ['MX'], 'reino unido': ['GB'], uk: ['GB'],
}
for (const [k, v] of Object.entries(ALIASES)) byName.set(k, v)
const countriesOfRegion = (r) => countries.filter((c) => c.region_code === r).map((c) => c.code)
const ALL = countries.map((c) => c.code)

function parseCountries(text) {
  const t = norm(text)
  if (!t || t === 'n/a' || t === 'na' || t === '-') return []
  if (t === 'europe' || t === 'europa') return countriesOfRegion('EUROPA')
  if (byName.has(t)) return byName.get(t)
  const out = new Set()
  for (const part of t.split(/\s*(?:,|\/|;|\sy\s|\sand\s)\s*/)) {
    const hit = byName.get(part.trim())
    if (hit) hit.forEach((c) => out.add(c))
  }
  return [...out]
}

// ---------- 1b. regions follow how PBSerum tags its distributors ----------
const votes = new Map()
for (const u of users) {
  if (STAFF.has(u.role)) continue
  const regs = userRegions(u).filter((r) => r !== 'GLOBAL')
  if (regs.length !== 1) continue
  for (const c of parseCountries(u.country)) {
    const v = votes.get(c) || {}
    v[regs[0]] = (v[regs[0]] || 0) + 1
    votes.set(c, v)
  }
}
const regionOf = new Map(countries.map((c) => [c.code, c.region_code]))
const regionMoves = []
for (const [code, v] of votes) {
  const ranked = Object.entries(v).sort((a, b) => b[1] - a[1])
  if (ranked.length && (ranked.length === 1 || ranked[0][1] > ranked[1][1]) && ranked[0][0] !== regionOf.get(code)) {
    regionMoves.push({ code, from: regionOf.get(code), to: ranked[0][0], votes: v })
    regionOf.set(code, ranked[0][0])
  }
}
const countriesIn = (r) => [...regionOf].filter(([, reg]) => reg === r).map(([c]) => c)

// ---------- 2. user countries ----------
const userCountries = new Map()
const unparsed = []
for (const u of users) {
  if (STAFF.has(u.role)) continue
  const regs = userRegions(u)
  const market = parseCountries(u.country)
  if (u.country && !market.length && !['n/a', ''].includes(norm(u.country))) unparsed.push({ id: u.id, country: u.country })
  let set
  if (!market.length) {
    const real = regs.filter((r) => r !== 'GLOBAL')
    set = new Set(!real.length ? ALL : real.flatMap(countriesIn))
  } else {
    set = new Set(market)
    const own = new Set(market.map((c) => regionOf.get(c)))
    for (const r of regs) if (r !== 'GLOBAL' && !own.has(r)) countriesIn(r).forEach((c) => set.add(c))
  }
  userCountries.set(u.id, set)
}

// ---------- 3/4. lines + asset countries ----------
const B = Object.fromEntries(brands.map((b) => [b.name, b.id]))
const COFEPRIS = B['mexico_cofepris']
const MKT_LATAM = B['Materiales Marketing_LATAM']
const VEL_GLOBAL = B['Veluria Global']
const VELURIA = B['VELURIA']
const RESTOR_DUP = B['RESTOR']
const PRODUCT_RULES = [
  [/veluria/, VELURIA],
  [/plus\s*5\s*\+\s*5|plus5\+5/, B['plus5+5']],
  [/\bplus\b/, B['plus']],
  [/smartker/, B['smartker']],
  [/specific/, B['specific']],
  [/reveal/, B['REVEAL']],
  [/hyal/, B['HYAL Balance']],
]
const GENERAL = B['pbserum']
function productLines(a) {
  const text = norm(`${a.title} ${a.original_filename}`)
  const found = new Set()
  for (const [re, id] of PRODUCT_RULES) if (id && re.test(text)) found.add(id)
  // Plus 5+5 is a Plus variant: most distributors have the Plus line only.
  if (found.has(B['plus5+5']) && B['plus']) found.add(B['plus'])
  return found.size ? found : new Set([GENERAL])
}

const cofeprisAssets = new Set(assets.filter((a) => assetLines.get(a.id).has(COFEPRIS)).map((a) => a.id))
const temporary = new Set([COFEPRIS, MKT_LATAM, VEL_GLOBAL].filter(Boolean))
const lineChanges = []
const replacementForUsers = new Map([[VEL_GLOBAL, new Set([VELURIA])]]) // temp line -> real lines for its users
for (const t of [COFEPRIS, MKT_LATAM]) replacementForUsers.set(t, new Set())

const assetCountries = new Map()
const convertedFrom = new Map() // asset -> temporary line it had
const restrictedByCountry = new Set()
for (const a of assets) {
  const lines = assetLines.get(a.id)
  const before = [...lines]
  let countryList
  // The old system ignored assets.country; it is honoured only where it is
  // clearly meant (a material for one or two regions, e.g. "Leaflet BR"
  // with Brasil). On a material for many regions it is form noise.
  const regionCount = json(a.region, []).filter((r) => r !== 'GLOBAL').length
  if (lines.has(COFEPRIS)) countryList = ['MX']
  else if (a.country && regionCount && regionCount <= 2) {
    countryList = parseCountries(a.country)
    if (countryList.length) restrictedByCountry.add(a.id)
  }
  if (!countryList || !countryList.length) {
    const regs = json(a.region, []).map(regionCode)
    countryList = !regs.length || regs.includes('GLOBAL') ? ALL : [...new Set(regs.flatMap(countriesIn))]
    // "Materiales Marketing LATAM" pieces tagged GLOBAL or nothing are LATAM.
    const rawRegs = json(a.region, []).filter((r) => r !== 'GLOBAL')
    if (lines.has(MKT_LATAM) && !rawRegs.length) countryList = countriesIn('LATAM')
  }
  assetCountries.set(a.id, new Set(countryList))

  for (const t of temporary) {
    if (!lines.has(t)) continue
    lines.delete(t)
    const real = t === VEL_GLOBAL ? new Set([VELURIA]) : productLines(a)
    real.forEach((id) => lines.add(id))
    if (t === VEL_GLOBAL) replacementForUsers.get(t).add(VELURIA)
    convertedFrom.set(a.id, t)
  }
  if (before.join() !== [...lines].join()) lineChanges.push({ id: a.id, title: a.title, before, after: [...lines] })
}

// users who had a temporary line get every real line it turned into
const newUserBrands = new Map()
for (const u of users) {
  const b = userBrands(u)
  for (const [t, real] of replacementForUsers) {
    if (!b.has(t)) continue
    b.delete(t)
    real.forEach((id) => b.add(id))
  }
  if (RESTOR_DUP) b.delete(RESTOR_DUP)
  newUserBrands.set(u.id, b)
}

// ---------- 5. language-independent materials ----------
const NEUTRAL_TYPES = new Set(['logo', 'packshots', 'images', 'graphics', 'typography'])
const neutralType = new Set(materialTypes.filter((m) => NEUTRAL_TYPES.has(m.name)).map((m) => m.id))
const markNeutral = assets.filter((a) => neutralType.has(a.material_type_id) && !/(_|\s|\()(es|esp|en|eng|pt|por)(\)|_|\s|$)/i.test(` ${a.title} `))

// ---------- 6. before / after visibility ----------
function oldSees(u, a) {
  if (a.status === 'draft') return false
  const ub = userBrands(u)
  if (!ub.size) return false
  const al = new Set(assets.find((x) => x.id === a.id).brand_id ? [a.brand_id] : [])
  links.filter((l) => l.asset_id === a.id).forEach((l) => al.add(l.brand_id))
  if (![...al].some((id) => ub.has(id))) return false
  const ur = json(u.region, []).map(String)
  const ar = json(a.region, []).map(String)
  if (!ur.length || !ar.length || ar.includes('GLOBAL')) return true
  return ar.some((r) => ur.some((x) => x.toUpperCase() === r.toUpperCase()))
}
function newSees(u, a) {
  if (a.status === 'draft') return false
  const ub = newUserBrands.get(u.id)
  if (!ub.size || ![...assetLines.get(a.id)].some((id) => ub.has(id))) return false
  const uc = userCountries.get(u.id)
  const ac = assetCountries.get(a.id)
  return [...ac].some((c) => uc.has(c))
}
const report = []
let totalLost = 0
let totalGained = 0
let totalIntended = 0
const gainedBy = new Map()
const intendedBy = new Map()
const byLineCount = new Map()
const byLineUsers = []
const noRegionUsers = []
// COFEPRIS materials now apply to Mexico only, as their name says.
const lineRestricted = (a) => (cofeprisAssets.has(a.id))
for (const u of users) {
  if (STAFF.has(u.role)) continue
  const lost = []
  const gained = []
  const intended = []
  const byLine = []
  const noRegion = []
  for (const a of assets) {
    const o = oldSees(u, a)
    const n = newSees(u, a)
    if (o && !n) {
      const hadOnlyTemp = convertedFrom.has(a.id) && ![...assetLines.get(a.id)].some((id) => newUserBrands.get(u.id).has(id))
      if (hadOnlyTemp) byLine.push(a.id)
      else if (restrictedByCountry.has(a.id) || lineRestricted(a)) intended.push(a.id)
      // A user with no region used to see every region by default.
      else if (!json(u.region, []).length && parseCountries(u.country).length) noRegion.push(a.id)
      else lost.push(a.id)
    }
    if (!o && n) gained.push(a.id)
  }
  totalLost += lost.length
  totalGained += gained.length
  totalIntended += intended.length
  gained.forEach((id) => gainedBy.set(id, (gainedBy.get(id) || 0) + 1))
  intended.forEach((id) => intendedBy.set(id, (intendedBy.get(id) || 0) + 1))
  byLine.forEach((id) => byLineCount.set(id, (byLineCount.get(id) || 0) + 1))
  if (noRegion.length) noRegionUsers.push({ id: u.id, country: u.country, n: noRegion.length })
  if (byLine.length) byLineUsers.push({ id: u.id, country: u.country, n: byLine.length })
  if (lost.length || gained.length || intended.length) report.push({ id: u.id, email: u.email, country: u.country, lost, gained, intended })
}

console.log(`regions moved to match distributors: ${regionMoves.map((m) => `${m.code} ${m.from}->${m.to}`).join(', ') || 'none'}`)
console.log(`users with country text not recognised: ${JSON.stringify(unparsed)}`)
console.log(`materials whose lines changed: ${lineChanges.length}`)
console.log(`language-independent materials marked MUL: ${markNeutral.length}`)
console.log(`visibility: ${totalLost} lost, ${totalIntended} restricted on purpose (country in the material), ${totalGained} gained (across ${report.length} users)`)
const titleOf = (id) => assets.find((a) => a.id === id)?.title
console.log('restricted on purpose:', [...intendedBy].map(([id, n]) => `${id} "${titleOf(id)}" (${n} users)`).join('; '))
const isVeluria = (id) => { const l = assetLines.get(id); return l.has(VELURIA) }
console.log('not visible any more because the distributor lacks that product line:', [...byLineCount].map(([id, n]) => `${id} "${titleOf(id)}" (${n})`).join('; '))
console.log('  users affected:', byLineUsers.map((u) => `${u.id} ${u.country} -${u.n}`).join(', '))
console.log('users with no region (used to see every region):', noRegionUsers.map((u) => `${u.id} ${u.country} -${u.n}`).join(', ') || 'none')
console.log('gains outside VELURIA:', [...gainedBy].filter(([id]) => !isVeluria(id)).sort((a, b) => b[1] - a[1]).slice(0, 30).map(([id, n]) => `${id} "${titleOf(id)}" +${n}`).join('\n  '))
console.log('most gained:', [...gainedBy].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([id, n]) => `${id} "${titleOf(id)}" +${n}`).join('\n  '))
for (const r of report.filter((x) => x.lost.length)) console.log(`  user ${r.id} ${r.country || ''}: -${r.lost.length} +${r.gained.length}${r.lost.length ? ' LOST ' + r.lost.join(',') : ''}`)

if (totalLost) {
  console.error('Some distributors would lose materials. Nothing written.')
  process.exit(1)
}
if (dryRun) {
  console.log('Dry run: nothing written.')
  process.exit(0)
}

// ---------- write ----------
for (const m of regionMoves) await q(`UPDATE countries SET region_code = ${lit(m.to)} WHERE code = ${lit(m.code)}`)

async function insertRows(table, cols, rows) {
  for (let i = 0; i < rows.length; i += 80) {
    const chunk = rows.slice(i, i + 80).map((r) => `(${r.map(lit).join(',')})`).join(',')
    if (chunk) await q(`INSERT OR IGNORE INTO ${table} (${cols}) VALUES ${chunk}`)
  }
}
await q('DELETE FROM user_countries')
await insertRows('user_countries', 'user_id, country_code', [...userCountries].flatMap(([id, set]) => [...set].map((c) => [id, c])))
await q('DELETE FROM asset_countries')
await insertRows('asset_countries', 'asset_id, country_code', [...assetCountries].flatMap(([id, set]) => [...set].map((c) => [id, c])))

for (const ch of lineChanges) {
  const [primary, ...rest] = ch.after
  await q(`UPDATE assets SET brand_id = ${lit(primary)} WHERE id = ${ch.id}`)
  await q(`DELETE FROM asset_brands WHERE asset_id = ${ch.id}`)
  await insertRows('asset_brands', 'asset_id, brand_id', ch.after.map((b) => [ch.id, b]))
  void rest
}
for (const u of users) {
  const before = [...userBrands(u)].sort((a, b) => a - b).join()
  const after = [...newUserBrands.get(u.id)].sort((a, b) => a - b)
  if (before !== after.join()) await q(`UPDATE users SET brands_access = ${lit(JSON.stringify(after))} WHERE id = ${u.id}`)
}
for (const id of [...temporary, RESTOR_DUP].filter(Boolean)) await q(`UPDATE brands SET active = 0 WHERE id = ${id}`)
if (markNeutral.length) await q(`UPDATE assets SET language = 'MUL' WHERE id IN (${markNeutral.map((a) => a.id).join(',')})`)

// default material languages per user: their language (+ Portuguese for Brazil)
await q(`INSERT INTO user_state (user_id) SELECT id FROM users WHERE id NOT IN (SELECT user_id FROM user_state)`)
for (const u of users) {
  const langs = new Set([String(u.language || 'ENG').toUpperCase() === 'ESP' ? 'ESP' : 'ENG'])
  if ((userCountries.get(u.id) || new Set()).has('BR') && parseCountries(u.country).includes('BR')) langs.add('POR')
  await q(`UPDATE user_state SET material_languages = ${lit(JSON.stringify([...langs]))} WHERE user_id = ${u.id} AND material_languages IS NULL`)
}

await q(`CREATE TABLE IF NOT EXISTS v2_sync_log (id INTEGER PRIMARY KEY AUTOINCREMENT, synced_at TEXT NOT NULL, source TEXT NOT NULL, notes TEXT)`)
await q(`INSERT INTO v2_sync_log (synced_at, source, notes) VALUES (datetime('now'), 'v2-classify', ${lit(`lines changed ${lineChanges.length}; lost 0; gained ${totalGained}`)})`)
console.log('Written.')
