#!/usr/bin/env node
// Hashes every plain-text password (PBKDF2, same format as hashPassword() in
// src/security.ts) and blanks the plain-text password history.
//
//   CLOUDFLARE_API_TOKEN=... node scripts/hash-passwords.mjs                 # v2
//   CLOUDFLARE_API_TOKEN=... node scripts/hash-passwords.mjs --dry-run       # count only
//   CLOUDFLARE_API_TOKEN=... node scripts/hash-passwords.mjs --production --confirm-production
//
// Production needs both flags, and only after the go-ahead to go live: once
// hashed, the deployed production code (plain-text comparison) can no
// longer check passwords, so run it right before deploying v2 to main.

import { webcrypto } from 'node:crypto'

const ACC = '31ed53ac2e7ebd095af5b7c407885124'
const DBS = { v2: 'fadbf73f-a6bd-4173-8c9e-c08ce0c892a9', production: 'c601bc0d-52e3-4b45-bc22-1683580c7c7e' }
const prod = process.argv.includes('--production')
if (prod && !process.argv.includes('--confirm-production')) {
  console.error('Refusing to touch production without --confirm-production.')
  process.exit(1)
}
const DB = prod ? DBS.production : DBS.v2
const dryRun = process.argv.includes('--dry-run')
const token = process.env.CLOUDFLARE_API_TOKEN
if (!token) {
  console.error('CLOUDFLARE_API_TOKEN is not set')
  process.exit(1)
}

async function q(sql) {
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACC}/d1/database/${DB}/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ sql }),
  })
  const body = await res.json()
  if (!body.success) throw new Error(`${sql.slice(0, 100)} -> ${JSON.stringify(body.errors)}`)
  return body.result[0].results
}
const b64u = (b) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
async function hash(password) {
  const salt = webcrypto.getRandomValues(new Uint8Array(16))
  const key = await webcrypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await webcrypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, key, 256)
  return `pbkdf2$100000$${b64u(salt)}$${b64u(new Uint8Array(bits))}`
}

const rows = await q("SELECT id, password_hash FROM users WHERE password_hash IS NOT NULL AND password_hash NOT LIKE 'pbkdf2$%'")
const history = await q("SELECT COUNT(*) AS n FROM password_history WHERE new_password <> '[cifrada]' OR old_password IS NOT NULL")
console.log(`${prod ? 'PRODUCTION' : 'v2'}: ${rows.length} plain-text passwords, ${history[0].n} plain-text history rows`)
if (dryRun) process.exit(0)
for (const r of rows) await q(`UPDATE users SET password_hash = '${await hash(String(r.password_hash).trim())}' WHERE id = ${Number(r.id)}`)
await q("UPDATE password_history SET old_password = NULL, new_password = '[cifrada]'")
const left = await q("SELECT COUNT(*) AS n FROM users WHERE password_hash NOT LIKE 'pbkdf2$%'")
console.log(`Done. Plain-text passwords left: ${left[0].n}`)
