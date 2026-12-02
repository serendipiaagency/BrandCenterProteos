#!/usr/bin/env node
// One-way resync of the database: production brand-portal-db -> brand-portal-db-v2.
//
// Production is only ever read, with plain SELECTs through the D1 HTTP API
// (not `wrangler d1 export`, which blocks the database while it runs). Any
// non-SELECT aimed at production is refused by q() below.
//
// Files are NOT copied: v2 reads production files through the read-only
// R2_PROD_READONLY binding (see wrangler.jsonc), and its own uploads go to
// brand-portal-assets-v2.
//
// Requires CLOUDFLARE_API_TOKEN in the environment.
//
// Usage:
//   node scripts/sync-prod-to-v2.mjs            # first copy (v2 must be empty)
//   node scripts/sync-prod-to-v2.mjs --reset    # wipe v2 and copy again
//                                               # (discards anything changed in v2)

const ACC = '31ed53ac2e7ebd095af5b7c407885124'
const PROD = 'c601bc0d-52e3-4b45-bc22-1683580c7c7e' // brand-portal-db (read only)
const V2 = 'fadbf73f-a6bd-4173-8c9e-c08ce0c892a9'   // brand-portal-db-v2

// Live password-reset tokens are secrets with no use in v2: table only.
const SKIP_DATA = new Set(['password_reset_tokens'])
// Parents before children, so foreign keys hold during the copy.
const ORDER = ['users', 'brands', 'sub_brands', 'material_types', 'labels', 'folders', 'assets', 'asset_brands', 'asset_labels', 'analytics_events', 'activity_log', 'password_history', 'user_requests', 'd1_migrations', 'password_reset_tokens']

const token = process.env.CLOUDFLARE_API_TOKEN
if (!token) {
  console.error('CLOUDFLARE_API_TOKEN is not set')
  process.exit(1)
}
const reset = process.argv.includes('--reset')

async function q(db, sql) {
  if (db === PROD && !/^\s*select/i.test(sql)) throw new Error('refusing non-SELECT on production')
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACC}/d1/database/${db}/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ sql }),
  })
  const body = await res.json()
  if (!body.success) throw new Error(`${sql.slice(0, 120)} -> ${JSON.stringify(body.errors)}`)
  return body.result[0].results
}

const lit = (v) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`)

const existing = await q(V2, "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'")
if (existing.length && !reset) {
  console.error(`v2 already has tables (${existing.map((r) => r.name).join(', ')}). Re-run with --reset to replace them.`)
  process.exit(1)
}
if (reset) {
  // Children first, mirroring ORDER in reverse; v2_sync_log last.
  const names = existing.map((r) => r.name)
  const dropOrder = [...ORDER].reverse().filter((n) => names.includes(n)).concat(names.filter((n) => !ORDER.includes(n)))
  for (const name of dropOrder) await q(V2, `DROP TABLE IF EXISTS "${name}"`)
  console.log(`dropped ${dropOrder.length} v2 tables`)
}

const schema = await q(PROD, "SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'")
const tables = schema.filter((s) => s.type === 'table')
const indexes = schema.filter((s) => s.type === 'index')
const unknown = tables.map((t) => t.name).filter((n) => !ORDER.includes(n))
if (unknown.length) throw new Error(`new production tables not in ORDER, add them first: ${unknown.join(', ')}`)

for (const t of tables) await q(V2, t.sql)

const report = []
for (const name of ORDER) {
  if (!tables.some((t) => t.name === name)) continue
  const prodCount = (await q(PROD, `SELECT COUNT(*) AS n FROM "${name}"`))[0].n
  if (SKIP_DATA.has(name)) {
    report.push({ name, prod: prodCount, v2: 0, note: 'not copied (live secrets)' })
    continue
  }
  for (let offset = 0; ; offset += 500) {
    const rows = await q(PROD, `SELECT * FROM "${name}" ORDER BY rowid LIMIT 500 OFFSET ${offset}`)
    if (!rows.length) break
    const cols = Object.keys(rows[0])
    for (let i = 0; i < rows.length; i += 40) {
      const values = rows.slice(i, i + 40).map((r) => `(${cols.map((c) => lit(r[c])).join(',')})`).join(',')
      await q(V2, `INSERT INTO "${name}" (${cols.map((c) => `"${c}"`).join(',')}) VALUES ${values}`)
    }
    if (rows.length < 500) break
  }
  report.push({ name, prod: prodCount, v2: (await q(V2, `SELECT COUNT(*) AS n FROM "${name}"`))[0].n })
}

for (const ix of indexes) await q(V2, ix.sql)

await q(V2, 'CREATE TABLE IF NOT EXISTS v2_sync_log (id INTEGER PRIMARY KEY AUTOINCREMENT, synced_at TEXT NOT NULL, source TEXT NOT NULL, notes TEXT)')
await q(V2, `INSERT INTO v2_sync_log (synced_at, source, notes) VALUES (datetime('now'), 'brand-portal-db', '${reset ? 'Resync (--reset)' : 'Initial copy'}; password_reset_tokens not copied')`)

console.table(report)
const mismatched = report.filter((r) => !r.note && r.prod !== r.v2)
if (mismatched.length) {
  console.error('Row count mismatch:', mismatched)
  process.exit(1)
}
console.log('All copied tables match production row counts.')
