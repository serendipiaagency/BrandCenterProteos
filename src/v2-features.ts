// v2 features: server-side favorites, "new since your last visit", curated
// kits, the new-materials email digest (preview only) and the catalog
// quality report. Registered from src/index.tsx after the session
// middleware, so c.get('user') is always the verified signed-in user.
//
// Tables: migrations/0010_v2_favorites_kits.sql.

import { canSeeAsset, isStaff, loadTargeting, type SessionUser, type Targeting } from './security'

type AssetRow = {
  id: number
  title: string | null
  original_filename: string | null
  description: string | null
  filename: string | null
  file_type: string | null
  file_size: number | null
  file_url: string | null
  thumbnail_url: string | null
  brand_id: number | null
  material_type_id: number | null
  region: string | null
  language: string | null
  status: string | null
  visibility: string | null
  created_at: string | null
  updated_at?: string | null
}

const ASSET_COLUMNS = `a.id, a.title, a.original_filename, a.description, a.filename, a.file_type, a.file_size,
  a.file_url, a.thumbnail_url, a.brand_id, a.material_type_id, a.region, a.language, a.status, a.visibility, a.created_at, a.updated_at`

// All assets plus their secondary lines, loaded once per request.
async function loadAssets(db: D1Database): Promise<{ assets: AssetRow[]; lines: Map<number, number[]>; targeting: Targeting }> {
  const [{ results: assets }, { results: links }, targeting] = await Promise.all([
    db.prepare(`SELECT ${ASSET_COLUMNS} FROM assets a`).all<AssetRow>(),
    db.prepare('SELECT asset_id, brand_id FROM asset_brands').all<{ asset_id: number; brand_id: number }>(),
    loadTargeting(db),
  ])
  const lines = new Map<number, number[]>()
  for (const link of links || []) {
    const list = lines.get(link.asset_id) || []
    list.push(Number(link.brand_id))
    lines.set(link.asset_id, list)
  }
  return { assets: assets || [], lines, targeting }
}

function visibleTo(user: SessionUser, assets: AssetRow[], lines: Map<number, number[]>, targeting: Targeting): AssetRow[] {
  return assets.filter((a) => canSeeAsset(user, a, lines.get(a.id) || [], targeting))
}

function slugify(text: string): string {
  const base = text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  const suffix = Math.random().toString(36).slice(2, 6)
  return `${base || 'kit'}-${suffix}`
}

function toIdList(value: unknown, max = 500): number[] {
  if (!Array.isArray(value)) return []
  const ids = value.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0)
  return Array.from(new Set(ids)).slice(0, max)
}

const escapeHtml = (value: unknown) =>
  String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!)

// Language marker in a filename ("..._EN_v01.pdf" → ENG). The last marker wins.
const FILENAME_LANGUAGES: [string, string[]][] = [
  ['ESP', ['es', 'esp', 'spa', 'espanol', 'spanish']],
  ['ENG', ['en', 'eng', 'english']],
  ['POR', ['pt', 'por', 'portugues', 'portuguese', 'br', 'bra']],
  ['FRA', ['fr', 'fra', 'french']],
  ['ITA', ['it', 'ita', 'italian']],
  ['DEU', ['de', 'deu', 'ger', 'german']],
  ['RUS', ['ru', 'rus', 'russian']],
]
function languageFromFilename(name: string | null): string | null {
  const w = ` ${String(name || '').replace(/\.[a-z0-9]{1,5}$/i, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `
  let found: string | null = null
  let pos = -1
  for (const [code, tokens] of FILENAME_LANGUAGES) {
    for (const t of tokens) {
      const i = w.lastIndexOf(` ${t} `)
      if (i > pos) {
        pos = i
        found = code
      }
    }
  }
  return found
}
function sameLanguage(a: string, b: string) {
  const canon = (x: string) => ({ SPA: 'ESP', ES: 'ESP', EN: 'ENG', BRA: 'POR', PT: 'POR' } as Record<string, string>)[x.toUpperCase()] || x.toUpperCase()
  return canon(a) === canon(b)
}

export function registerV2Features(app: any) {
  // ---------------- Favorites + per-user state ----------------

  app.get('/api/public/me/state', async (c: any) => {
    const user: SessionUser = c.get('user')
    const [{ results: favs }, state] = await Promise.all([
      c.env.DB.prepare('SELECT asset_id FROM user_favorites WHERE user_id = ? ORDER BY created_at DESC').bind(user.id).all(),
      c.env.DB.prepare('SELECT last_seen_at, digest_opt_in FROM user_state WHERE user_id = ?').bind(user.id).first(),
    ])
    return c.json({
      favorites: (favs || []).map((r: any) => Number(r.asset_id)),
      lastSeenAt: state?.last_seen_at || null,
      digestOptIn: state ? state.digest_opt_in === 1 : true,
      isStaff: isStaff(user),
      canManageAssets: user.permissions.includes('assets.manage'),
      materialLanguages: user.materialLanguages,
      impersonatedBy: user.impersonatedBy || null,
    })
  })

  // Marks this visit. Returns the previous one so the catalog can show
  // what is new since then.
  app.post('/api/public/me/seen', async (c: any) => {
    const user: SessionUser = c.get('user')
    const previous = await c.env.DB.prepare('SELECT last_seen_at FROM user_state WHERE user_id = ?').bind(user.id).first()
    await c.env.DB.prepare(`
      INSERT INTO user_state (user_id, last_seen_at, updated_at) VALUES (?, datetime('now'), datetime('now'))
      ON CONFLICT(user_id) DO UPDATE SET last_seen_at = datetime('now'), updated_at = datetime('now')
    `).bind(user.id).run()
    return c.json({ previous: previous?.last_seen_at || null })
  })

  app.put('/api/public/me/digest', async (c: any) => {
    const user: SessionUser = c.get('user')
    const { optIn } = await c.req.json().catch(() => ({}))
    await c.env.DB.prepare(`
      INSERT INTO user_state (user_id, digest_opt_in, updated_at) VALUES (?, ?, datetime('now'))
      ON CONFLICT(user_id) DO UPDATE SET digest_opt_in = excluded.digest_opt_in, updated_at = datetime('now')
    `).bind(user.id, optIn ? 1 : 0).run()
    return c.json({ success: true, digestOptIn: !!optIn })
  })

  app.put('/api/public/favorites/:assetId', async (c: any) => {
    const user: SessionUser = c.get('user')
    const assetId = Number(c.req.param('assetId'))
    if (!Number.isInteger(assetId)) return c.json({ error: 'Invalid asset' }, 400)
    await c.env.DB.prepare('INSERT OR IGNORE INTO user_favorites (user_id, asset_id) VALUES (?, ?)').bind(user.id, assetId).run()
    return c.json({ success: true })
  })

  app.delete('/api/public/favorites/:assetId', async (c: any) => {
    const user: SessionUser = c.get('user')
    await c.env.DB.prepare('DELETE FROM user_favorites WHERE user_id = ? AND asset_id = ?').bind(user.id, Number(c.req.param('assetId'))).run()
    return c.json({ success: true })
  })

  // One-time merge of favorites kept in the browser before v2.
  app.post('/api/public/favorites/import', async (c: any) => {
    const user: SessionUser = c.get('user')
    const { ids } = await c.req.json().catch(() => ({ ids: [] }))
    const list = toIdList(ids, 1000)
    if (list.length) {
      await c.env.DB.batch(list.map((id) => c.env.DB.prepare('INSERT OR IGNORE INTO user_favorites (user_id, asset_id) VALUES (?, ?)').bind(user.id, id)))
    }
    return c.json({ success: true, imported: list.length })
  })

  // ---------------- Kits ----------------

  async function kitRows(db: D1Database) {
    const [{ results: kits }, { results: items }] = await Promise.all([
      db.prepare('SELECT k.*, u.name AS author_name FROM kits k LEFT JOIN users u ON u.id = k.created_by ORDER BY k.updated_at DESC').all<any>(),
      db.prepare('SELECT kit_id, asset_id FROM kit_assets ORDER BY kit_id, position').all<any>(),
    ])
    const byKit = new Map<number, number[]>()
    for (const row of items || []) {
      const list = byKit.get(row.kit_id) || []
      list.push(Number(row.asset_id))
      byKit.set(row.kit_id, list)
    }
    return (kits || []).map((k: any) => ({ ...k, asset_ids: byKit.get(k.id) || [] }))
  }

  // Kits for the catalog: only the assets this user may see; kits left
  // empty for them are hidden.
  app.get('/api/public/kits', async (c: any) => {
    const user: SessionUser = c.get('user')
    const [kits, { assets, lines, targeting }] = await Promise.all([kitRows(c.env.DB), loadAssets(c.env.DB)])
    const visible = new Set(visibleTo(user, assets, lines, targeting).map((a) => a.id))
    const out = kits
      .map((k: any) => ({
        id: k.id,
        slug: k.slug,
        title: k.title,
        title_en: k.title_en,
        description: k.description,
        description_en: k.description_en,
        updated_at: k.updated_at,
        asset_ids: k.asset_ids.filter((id: number) => visible.has(id)),
        total_count: k.asset_ids.length,
      }))
      .filter((k: any) => k.asset_ids.length > 0)
    return c.json({ kits: out })
  })

  app.get('/api/kits', async (c: any) => {
    if (!isStaff(c.get('user'))) return c.json({ error: 'Forbidden' }, 403)
    return c.json({ kits: await kitRows(c.env.DB) })
  })

  async function saveKitAssets(db: D1Database, kitId: number, assetIds: number[]) {
    await db.prepare('DELETE FROM kit_assets WHERE kit_id = ?').bind(kitId).run()
    if (assetIds.length) {
      await db.batch(assetIds.map((id, i) => db.prepare('INSERT INTO kit_assets (kit_id, asset_id, position) VALUES (?, ?, ?)').bind(kitId, id, i)))
    }
  }

  app.post('/api/kits', async (c: any) => {
    const user: SessionUser = c.get('user')
    const body = await c.req.json().catch(() => ({}))
    const title = String(body.title || '').trim()
    const assetIds = toIdList(body.asset_ids)
    if (!title) return c.json({ error: 'El kit necesita un nombre' }, 400)
    if (!assetIds.length) return c.json({ error: 'Selecciona al menos un material' }, 400)
    const slug = slugify(title)
    const result = await c.env.DB.prepare(`
      INSERT INTO kits (slug, title, title_en, description, description_en, created_by) VALUES (?, ?, ?, ?, ?, ?)
    `).bind(slug, title, body.title_en?.trim() || null, body.description?.trim() || null, body.description_en?.trim() || null, user.id).run()
    const kitId = Number(result.meta.last_row_id)
    await saveKitAssets(c.env.DB, kitId, assetIds)
    await c.env.DB.prepare("INSERT INTO activity_log (user_id, action, details) VALUES (?, 'kit_created', ?)").bind(user.id, JSON.stringify({ kitId, slug, assets: assetIds.length })).run()
    return c.json({ success: true, id: kitId, slug })
  })

  app.put('/api/kits/:id', async (c: any) => {
    const id = Number(c.req.param('id'))
    const body = await c.req.json().catch(() => ({}))
    const kit = await c.env.DB.prepare('SELECT id FROM kits WHERE id = ?').bind(id).first()
    if (!kit) return c.json({ error: 'Kit not found' }, 404)
    const title = String(body.title || '').trim()
    if (!title) return c.json({ error: 'El kit necesita un nombre' }, 400)
    await c.env.DB.prepare(`
      UPDATE kits SET title = ?, title_en = ?, description = ?, description_en = ?, updated_at = datetime('now') WHERE id = ?
    `).bind(title, body.title_en?.trim() || null, body.description?.trim() || null, body.description_en?.trim() || null, id).run()
    if (Array.isArray(body.asset_ids)) await saveKitAssets(c.env.DB, id, toIdList(body.asset_ids))
    return c.json({ success: true })
  })

  app.delete('/api/kits/:id', async (c: any) => {
    const id = Number(c.req.param('id'))
    await c.env.DB.prepare('DELETE FROM kit_assets WHERE kit_id = ?').bind(id).run()
    await c.env.DB.prepare('DELETE FROM kits WHERE id = ?').bind(id).run()
    return c.json({ success: true })
  })

  // ---------------- New-materials email digest (preview only) ----------------
  // Nothing here sends email: v2 holds a copy of the real users, so sending
  // stays off until it is explicitly approved and wired to a schedule.

  const DIGEST_COPY: Record<string, any> = {
    es: {
      subject: (n: number, u: number) => n && u ? `${n} ${n === 1 ? 'material nuevo' : 'materiales nuevos'} y ${u} ${u === 1 ? 'actualizado' : 'actualizados'} en el Brand Center` : n ? `${n} ${n === 1 ? 'material nuevo' : 'materiales nuevos'} en el Brand Center` : `${u} ${u === 1 ? 'material actualizado' : 'materiales actualizados'} en el Brand Center`,
      hello: (name: string) => `Hola ${name},`,
      intro: (days: number) => `Esto es lo que ha cambiado en el Brand Center en los últimos ${days} días para tus líneas y tu país:`,
      newTitle: 'Nuevos',
      updatedTitle: 'Actualizados (ya tienes la última versión en el catálogo)',
      updatedOn: 'actualizado el',
      cta: 'Ver las novedades',
      footer: 'Recibes este resumen porque tienes acceso al Brand Center de PBSerum. Puedes desactivarlo desde «Accesos rápidos» en el catálogo.',
    },
    en: {
      subject: (n: number, u: number) => n && u ? `${n} new and ${u} updated ${n + u === 1 ? 'material' : 'materials'} in the Brand Center` : n ? `${n} new ${n === 1 ? 'material' : 'materials'} in the Brand Center` : `${u} updated ${u === 1 ? 'material' : 'materials'} in the Brand Center`,
      hello: (name: string) => `Hi ${name},`,
      intro: (days: number) => `This is what changed in the Brand Center over the last ${days} days for your product lines and country:`,
      newTitle: 'New',
      updatedTitle: 'Updated (the latest version is already in the catalogue)',
      updatedOn: 'updated on',
      cta: 'See what is new',
      footer: 'You receive this digest because you have access to the PBSerum Brand Center. You can turn it off from "Quick access" in the catalog.',
    },
  }

  function digestLanguage(code: string | null) {
    return String(code || '').toUpperCase().startsWith('ES') ? 'es' : 'en'
  }

  async function digestFor(c: any, userRow: any, days: number, data?: { assets: AssetRow[]; lines: Map<number, number[]>; targeting: Targeting }, userCountries?: Map<number, string[]>) {
    const { assets, lines, targeting } = data || (await loadAssets(c.env.DB))
    let countries = userCountries?.get(userRow.id)
    if (!countries) {
      const { results } = await c.env.DB.prepare('SELECT country_code FROM user_countries WHERE user_id = ?').bind(userRow.id).all()
      countries = (results || []).map((r: any) => String(r.country_code))
    }
    let brandsAccess: number[] = []
    try {
      brandsAccess = JSON.parse(userRow.brands_access || '[]').map(Number)
    } catch {
      brandsAccess = []
    }
    let regions: string[] = []
    try {
      const parsed = JSON.parse(userRow.region || '[]')
      regions = Array.isArray(parsed) ? parsed : [String(parsed)]
    } catch {
      regions = userRow.region ? [String(userRow.region)] : []
    }
    const sessionLike: SessionUser = { ...userRow, brandsAccess, regions, countries, permissions: [], scope: 'all', materialLanguages: [] }
    const since = Date.now() - days * 86400000
    const ts = (v?: string | null) => (v ? Date.parse(String(v).replace(' ', 'T') + (/[zZ+]/.test(String(v)) ? '' : 'Z')) : NaN)
    const visible = visibleTo(sessionLike, assets, lines, targeting).filter((a) => a.status !== 'draft')
    const fresh = visible
      .filter((a) => ts(a.created_at) >= since)
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    // Updated: published before the period and changed (file or details) in it.
    const updated = visible
      .filter((a) => ts(a.created_at) < since && ts(a.updated_at) >= since && ts(a.updated_at) - ts(a.created_at) > 3600000)
      .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
    return { user: sessionLike, assets: fresh, updated }
  }

  function digestHtml(origin: string, userRow: any, assets: AssetRow[], days: number, updated: AssetRow[] = []) {
    const lang = digestLanguage(userRow.language)
    const copy = DIGEST_COPY[lang]
    const fmt = (v?: string | null) => (v ? new Date(String(v).replace(' ', 'T') + (/[zZ+]/.test(String(v)) ? '' : 'Z')).toLocaleDateString(lang === 'es' ? 'es-ES' : 'en-GB', { day: 'numeric', month: 'short' }) : '')
    const list = (items: AssetRow[], withDate: boolean) =>
      items
        .slice(0, 12)
        .map(
          (a) => `
        <tr><td style="padding:10px 0;border-bottom:1px solid #e6eaf0">
          <a href="${origin}/catalog-v2?asset=${a.id}" style="color:#002245;font-weight:600;text-decoration:none">${escapeHtml(a.title || a.original_filename)}</a>
          <div style="color:#5b6675;font-size:13px">${escapeHtml((a.file_type || '').split('/').pop())}${withDate ? ` · ${escapeHtml(copy.updatedOn)} ${escapeHtml(fmt(a.updated_at))}` : ''}</div>
        </td></tr>`,
        )
        .join('') + (items.length > 12 ? `<tr><td style="color:#5b6675;font-size:13px;padding-top:8px">+${items.length - 12}</td></tr>` : '')
    const section = (title: string, items: AssetRow[], withDate: boolean) =>
      items.length ? `<p style="font-weight:700;color:#002245;margin:20px 0 4px">${escapeHtml(title)}</p><table width="100%" cellpadding="0" cellspacing="0">${list(items, withDate)}</table>` : ''
    return `<!doctype html><html><body style="margin:0;background:#f5f7fa;font-family:Arial,Helvetica,sans-serif">
      <table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:12px;padding:32px">
        <tr><td style="font-size:20px;color:#002245;font-weight:700;padding-bottom:16px">PBSerum Brand Center</td></tr>
        <tr><td style="color:#1d2530;font-size:15px;line-height:1.5">
          <p>${escapeHtml(copy.hello(userRow.name || ''))}</p>
          <p>${escapeHtml(copy.intro(days))}</p>
          ${section(copy.newTitle, assets, false)}
          ${section(copy.updatedTitle, updated, true)}
          <p style="padding-top:20px"><a href="${origin}/catalog-v2?nuevos=1" style="background:#0071f2;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">${escapeHtml(copy.cta)}</a></p>
          <p style="color:#8a94a3;font-size:12px;padding-top:16px">${escapeHtml(copy.footer)}</p>
        </td></tr>
      </table></td></tr></table></body></html>`
  }

  // Who would receive the digest for the period, and how many materials each.
  app.get('/api/admin/digest', async (c: any) => {
    const days = Math.min(Math.max(Number(c.req.query('days')) || 14, 1), 60)
    const data = await loadAssets(c.env.DB)
    const { results: uc } = await c.env.DB.prepare('SELECT user_id, country_code FROM user_countries').all()
    const userCountries = new Map<number, string[]>()
    for (const r of uc || []) {
      const list = userCountries.get(r.user_id) || []
      list.push(String(r.country_code))
      userCountries.set(r.user_id, list)
    }
    const { results: users } = await c.env.DB.prepare(`
      SELECT u.id, u.email, u.name, u.role, u.region, u.country, u.language, u.brands_access,
             COALESCE(s.digest_opt_in, 1) AS digest_opt_in
      FROM users u LEFT JOIN user_state s ON s.user_id = u.id
      WHERE u.active = 1 AND u.role NOT IN ('admin', 'marketing')
    `).all()
    const rows = []
    for (const u of users || []) {
      const { assets, updated } = await digestFor(c, u, days, data, userCountries)
      rows.push({ id: u.id, name: u.name, email: u.email, role: u.role, language: digestLanguage(u.language), optIn: u.digest_opt_in === 1, count: assets.length, updated: updated.length })
    }
    rows.sort((a, b) => b.count + b.updated - (a.count + a.updated))
    return c.json({
      days,
      sendingEnabled: false,
      frequencyDays: 14,
      recipients: rows.filter((r) => r.optIn && r.count + r.updated > 0).length,
      users: rows,
    })
  })

  app.get('/api/admin/digest/:userId', async (c: any) => {
    const days = Math.min(Math.max(Number(c.req.query('days')) || 14, 1), 60)
    const userRow = await c.env.DB.prepare('SELECT id, email, name, role, region, country, language, brands_access FROM users WHERE id = ?').bind(c.req.param('userId')).first()
    if (!userRow) return c.json({ error: 'User not found' }, 404)
    const { assets, updated } = await digestFor(c, userRow, days)
    const lang = digestLanguage(userRow.language)
    const origin = new URL(c.req.url).origin
    return c.json({
      to: userRow.email,
      language: lang,
      subject: DIGEST_COPY[lang].subject(assets.length, updated.length),
      count: assets.length,
      updated: updated.length,
      html: digestHtml(origin, userRow, assets, days, updated),
    })
  })

  // ---------------- Catalog quality ----------------

  app.get('/api/admin/catalog-quality', async (c: any) => {
    const db: D1Database = c.env.DB
    const [{ assets: everything, lines, targeting }, { results: dl }] = await Promise.all([
      loadAssets(db),
      db.prepare(`SELECT asset_id, MAX(timestamp) AS last_download, COUNT(*) AS downloads FROM analytics_events WHERE event_type = 'download' GROUP BY asset_id`).all<any>(),
    ])
    const downloads = new Map<number, any>((dl || []).map((r: any) => [Number(r.asset_id), r]))
    const item = (a: AssetRow, extra: Record<string, unknown> = {}) => ({
      id: a.id,
      title: a.title || a.original_filename,
      file_type: a.file_type,
      file_size: a.file_size,
      filename: a.filename,
      file_url: a.file_url,
      thumbnail_url: a.thumbnail_url,
      status: a.status,
      created_at: a.created_at,
      ...extra,
    })
    const blank = (v: unknown) => v === null || v === undefined || String(v).trim() === '' || String(v).trim() === '[]'
    // Checks look at published materials; drafts are listed on their own.
    const drafts = everything.filter((a) => a.status === 'draft')
    const assets = everything.filter((a) => a.status !== 'draft')

    const titleCount = new Map<string, number>()
    for (const a of assets) {
      const key = String(a.title || a.original_filename || '').trim().toLowerCase()
      if (key) titleCount.set(key, (titleCount.get(key) || 0) + 1)
    }
    const yearAgo = Date.now() - 365 * 86400000
    const parsed = (v: string | null | undefined) => (v ? Date.parse(String(v).replace(' ', 'T') + (String(v).includes('Z') ? '' : 'Z')) : NaN)

    const checks = [
      { id: 'no_thumbnail', severity: 'high', items: assets.filter((a) => blank(a.thumbnail_url)).map((a) => item(a)) },
      { id: 'no_line', severity: 'high', items: assets.filter((a) => !a.brand_id && !(lines.get(a.id) || []).length).map((a) => item(a)) },
      { id: 'no_category', severity: 'medium', items: assets.filter((a) => !a.material_type_id).map((a) => item(a)) },
      { id: 'no_language', severity: 'medium', items: assets.filter((a) => blank(a.language)).map((a) => item(a)) },
      {
        id: 'language_mismatch',
        severity: 'medium',
        items: assets
          .map((a) => ({ a, named: languageFromFilename(a.original_filename) }))
          .filter(({ a, named }) => named && a.language && !sameLanguage(named, a.language))
          .map(({ a, named }) => item(a, { note: `Guardado: ${a.language} · Nombre del archivo: ${named}` })),
      },
      { id: 'no_countries', severity: 'high', items: assets.filter((a) => a.visibility !== 'private' && !(targeting.countries.get(a.id) || []).length).map((a) => item(a)) },
      { id: 'no_description', severity: 'low', items: assets.filter((a) => blank(a.description)).map((a) => item(a)) },
      {
        id: 'duplicate_title',
        severity: 'medium',
        items: assets
          .filter((a) => (titleCount.get(String(a.title || a.original_filename || '').trim().toLowerCase()) || 0) > 1)
          .sort((a, b) => String(a.title).localeCompare(String(b.title)))
          .map((a) => item(a)),
      },
      { id: 'draft', severity: 'info', items: drafts.map((a) => item(a)) },
      {
        id: 'never_downloaded',
        severity: 'info',
        items: assets
          .filter((a) => parsed(a.created_at) < yearAgo && !(parsed(downloads.get(a.id)?.last_download) >= yearAgo))
          .map((a) => item(a, { last_download: downloads.get(a.id)?.last_download || null })),
      },
      { id: 'huge_file', severity: 'info', items: assets.filter((a) => Number(a.file_size) > 500 * 1024 * 1024).map((a) => item(a)) },
    ]
    const weights: Record<string, number> = { high: 3, medium: 2, low: 1, info: 0 }
    const maxPenalty = assets.length * (3 + 3 + 3 + 2 + 2 + 2 + 1 + 2)
    const penalty = checks.reduce((sum, ch) => sum + ch.items.length * weights[ch.severity], 0)
    const score = assets.length ? Math.max(0, Math.round(100 - (penalty / maxPenalty) * 100)) : 100
    return c.json({ total: assets.length, drafts: drafts.length, score, checks: checks.map((ch) => ({ ...ch, count: ch.items.length })) })
  })
}
