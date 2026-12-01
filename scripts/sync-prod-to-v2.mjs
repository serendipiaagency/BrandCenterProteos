#!/usr/bin/env node
// One-way resync: production (brand-portal-db / brand-portal-assets) → v2
// (brand-portal-db-v2 / brand-portal-assets-v2). Never writes back to prod —
// every prod call below is read-only (d1 export, r2 object get).
//
// Requires: CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID in the
// environment, and the real v2 database_id / bucket_name already filled
// into wrangler.jsonc on this branch (see the TODOs there).
//
// Usage:
//   node scripts/sync-prod-to-v2.mjs            # full resync (D1 + R2)
//   node scripts/sync-prod-to-v2.mjs --db-only   # just the database
//   node scripts/sync-prod-to-v2.mjs --dry-run   # show what would run, do nothing

import { execSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const PROD_DB = 'brand-portal-db'
const V2_DB = 'brand-portal-db-v2'
const PROD_BUCKET = 'brand-portal-assets'
const V2_BUCKET = 'brand-portal-assets-v2'

const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const dbOnly = args.includes('--db-only')

const run = (cmd) => {
  console.log(`$ ${cmd}`)
  if (dryRun) return ''
  return execSync(cmd, { stdio: 'inherit', encoding: 'utf-8' })
}

async function syncDatabase() {
  console.log('\n=== 1. Exportando D1 de producción (solo lectura) ===')
  const tmp = mkdtempSync(path.join(tmpdir(), 'brandcenter-sync-'))
  const dumpFile = path.join(tmp, 'prod-dump.sql')

  // wrangler d1 export dumps schema+data as plain SQL
  run(`npx wrangler d1 export ${PROD_DB} --output="${dumpFile}" --remote`)

  console.log('\n=== 2. Vaciando tablas de v2 antes de importar (para que quede un espejo exacto) ===')
  // NOTE: this is destructive but only ever targets the v2 database, never prod.
  // Safer than DROP TABLE because it keeps the v2 schema from migrations in sync.
  const wipeSql = `
    PRAGMA foreign_keys = OFF;
    DELETE FROM assets;
    DELETE FROM asset_brands;
    DELETE FROM asset_labels;
    DELETE FROM analytics_events;
    DELETE FROM activity_log;
    DELETE FROM users;
    DELETE FROM brands;
    DELETE FROM sub_brands;
    DELETE FROM material_types;
    DELETE FROM labels;
    PRAGMA foreign_keys = ON;
  `.trim()
  const wipeFile = path.join(tmp, 'wipe-v2.sql')
  writeFileSync(wipeFile, wipeSql)
  run(`npx wrangler d1 execute ${V2_DB} --file="${wipeFile}" --remote`)

  console.log('\n=== 3. Importando el dump de producción en v2 ===')
  run(`npx wrangler d1 execute ${V2_DB} --file="${dumpFile}" --remote`)

  console.log('\n=== 4. Registrando la fecha de la copia (para el indicador en la barra admin) ===')
  const stampSql = `
    CREATE TABLE IF NOT EXISTS v2_sync_log (id INTEGER PRIMARY KEY, synced_at DATETIME DEFAULT CURRENT_TIMESTAMP);
    INSERT INTO v2_sync_log (id, synced_at) VALUES (1, CURRENT_TIMESTAMP)
      ON CONFLICT(id) DO UPDATE SET synced_at = CURRENT_TIMESTAMP;
  `.trim()
  const stampFile = path.join(tmp, 'stamp.sql')
  writeFileSync(stampFile, stampSql)
  run(`npx wrangler d1 execute ${V2_DB} --file="${stampFile}" --remote`)

  console.log('✅ D1 sincronizada.')
}

async function syncFiles() {
  console.log('\n=== 5. Copiando archivos de R2 (producción → v2) ===')
  console.log('Esto puede tardar bastante con ~280 assets; algunos de varios cientos de MB.')

  const listRaw = run(`npx wrangler r2 object list ${PROD_BUCKET} --json`)
  if (dryRun) {
    console.log('(dry-run: no se listan ni copian archivos de verdad)')
    return
  }

  const objects = JSON.parse(listRaw || '[]')
  console.log(`Encontrados ${objects.length} objetos en ${PROD_BUCKET}.`)

  let done = 0
  for (const obj of objects) {
    const key = obj.key
    // Download from prod, upload to v2 — never writes to the prod bucket.
    const tmp = mkdtempSync(path.join(tmpdir(), 'r2-sync-'))
    const localFile = path.join(tmp, 'object.bin')
    run(`npx wrangler r2 object get ${PROD_BUCKET}/${JSON.stringify(key)} --file="${localFile}"`)
    run(`npx wrangler r2 object put ${V2_BUCKET}/${JSON.stringify(key)} --file="${localFile}"`)
    done++
    if (done % 25 === 0) console.log(`  ... ${done}/${objects.length}`)
  }
  console.log(`✅ ${done} archivos copiados a ${V2_BUCKET}.`)
}

async function main() {
  if (dryRun) console.log('*** DRY RUN — no se ejecuta nada realmente ***\n')

  await syncDatabase()
  if (!dbOnly) {
    await syncFiles()
  } else {
    console.log('\n(--db-only: no se copian archivos de R2 en esta pasada)')
  }

  console.log('\n✅ Resincronización prod → v2 completada.')
}

main().catch((err) => {
  console.error('❌ Error en la resincronización:', err.message)
  process.exit(1)
})
