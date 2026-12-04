#!/usr/bin/env node
// Read-only check of production before going live with v2. Only SELECTs
// (anything else is refused) plus the list of secret NAMES of the Pages
// project. Changes nothing.
//
//   CLOUDFLARE_API_TOKEN=... node scripts/prod-preflight.mjs

import { execFileSync } from 'node:child_process'

const ACC = '31ed53ac2e7ebd095af5b7c407885124'
const PROD = 'c601bc0d-52e3-4b45-bc22-1683580c7c7e'
const token = process.env.CLOUDFLARE_API_TOKEN
if (!token) {
  console.error('CLOUDFLARE_API_TOKEN is not set')
  process.exit(1)
}
async function q(sql) {
  if (!/^\s*select/i.test(sql)) throw new Error('read-only: SELECT only')
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACC}/d1/database/${PROD}/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ sql }),
  })
  const body = await res.json()
  if (!body.success) throw new Error(`${sql.slice(0, 100)} -> ${JSON.stringify(body.errors)}`)
  return body.result[0].results
}
const one = async (sql) => Object.values((await q(sql))[0] || {})[0]

const checks = []
const add = (name, value, ok, note = '') => checks.push({ name, value, ok, note })

const tables = (await q("SELECT name FROM sqlite_master WHERE type='table'")).map((r) => r.name)
const v2Tables = ['user_favorites', 'user_state', 'kits', 'kit_assets', 'regions', 'countries', 'user_countries', 'asset_countries', 'asset_audience', 'roles', 'user_roles', 'invitations']
add('v2 tables already in production', v2Tables.filter((t) => tables.includes(t)).join(', ') || 'none', true, 'expected: none (migrations 0010-0012 add them)')
add('active users', await one('SELECT COUNT(*) FROM users WHERE active = 1'), true)
const plain = await one("SELECT COUNT(*) FROM users WHERE password_hash NOT LIKE 'pbkdf2$%'")
add('plain-text passwords', plain, true, 'hashed by scripts/hash-passwords.mjs at go-live')
add('plain-text password history rows', await one("SELECT COUNT(*) FROM password_history WHERE new_password IS NOT NULL AND new_password <> '[cifrada]'"), true, 'blanked at go-live')
add('assets', await one('SELECT COUNT(*) FROM assets'), true)
add('assets created in the last 7 days', await one("SELECT COUNT(*) FROM assets WHERE created_at >= datetime('now','-7 days')"), true, 'anything new since the v2 copy is picked up by the resync')
const usersSql = (await q("SELECT sql FROM sqlite_master WHERE name='users'"))[0]?.sql || ''
add('users.role CHECK constraint', /CHECK\s*\(role IN/.test(usersSql) ? 'present' : 'absent', true, 'kept as is: v2 stores the full role in user_roles')
const columns = (await q("SELECT name FROM pragma_table_info('assets')")).map((r) => r.name)
add('assets.visibility column', columns.includes('visibility') ? 'present' : 'absent', !columns.includes('visibility'), 'added by migration 0011')
const temp = await q("SELECT name, active FROM brands WHERE name IN ('mexico_cofepris','Materiales Marketing_LATAM','Veluria Global','RESTOR')")
add('temporary lines still active', temp.filter((b) => b.active === 1).map((b) => b.name).join(', ') || 'none', true, 'converted by scripts/v2-classify.mjs')

let secrets = 'unknown'
try {
  const out = execFileSync('npx', ['wrangler', 'pages', 'secret', 'list', '--project-name', 'brandcenter-pbserum'], { encoding: 'utf8', env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: ACC }, stdio: ['ignore', 'pipe', 'ignore'] })
  secrets = (out.match(/^\s*-?\s*([A-Z_]+):/gm) || []).map((s) => s.replace(/[-:\s]/g, '')).join(', ') || 'none'
} catch {
  secrets = 'could not list'
}
add('production secrets (names only)', secrets, true, secrets.includes('SESSION_SECRET') ? '' : 'SESSION_SECRET must be added at go-live')

console.log('Production preflight (read-only)\n')
for (const c of checks) console.log(`${c.ok ? '·' : '!'} ${c.name}: ${c.value}${c.note ? `  — ${c.note}` : ''}`)
