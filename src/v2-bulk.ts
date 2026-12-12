// v2 bulk editing for the admin library: change line, category, language,
// status, countries and labels of many materials at once, and undo it.
//
//   POST /api/assets/bulk-update   { asset_ids, changes } -> { updated, undo }
//   changes.categories / brands / countries / labels: { mode: add|remove|set, values }
//   POST /api/assets/bulk-restore  { undo }               -> { restored }
//
// `undo` is a snapshot of every touched field taken just before the change;
// sending it back to bulk-restore puts each material exactly as it was.
// Both paths fall under /api/assets (write) -> needs assets.manage.

type Mode = 'set' | 'add' | 'remove'
type ListChange<T> = { mode: Mode; values: T[] }
type Changes = {
  material_type_id?: number | null
  language?: string
  status?: 'published' | 'draft'
  brands?: ListChange<number>
  countries?: ListChange<string>
  labels?: ListChange<number>
  categories?: ListChange<number>
}
type Snapshot = {
  id: number
  brand_id: number | null
  material_type_id: number | null
  language: string | null
  status: string | null
  brands: number[]
  countries: string[]
  labels: number[]
  categories: number[]
}

const LANGS = new Set(['ESP', 'ENG', 'POR', 'FRA', 'DEU', 'ITA', 'MUL'])
const MAX = 1000

const ints = (v: unknown): number[] => (Array.isArray(v) ? v.map(Number).filter((n) => Number.isInteger(n) && n > 0) : [])
const codes = (v: unknown): string[] =>
  Array.isArray(v) ? v.map((x) => String(x).toUpperCase()).filter((x) => /^[A-Z]{2}$/.test(x)) : []

function listChange<T>(raw: any, parse: (v: unknown) => T[]): ListChange<T> | undefined {
  if (!raw || !['set', 'add', 'remove'].includes(raw.mode)) return undefined
  return { mode: raw.mode, values: parse(raw.values) }
}

async function chunked<T>(items: T[], size: number, fn: (part: T[]) => Promise<void>) {
  for (let i = 0; i < items.length; i += size) await fn(items.slice(i, i + size))
}

async function snapshot(db: D1Database, ids: number[]): Promise<Snapshot[]> {
  const out = new Map<number, Snapshot>()
  await chunked(ids, 90, async (part) => {
    const q = part.map(() => '?').join(',')
    const [assets, brands, countries, labels, cats] = await Promise.all([
      db.prepare(`SELECT id, brand_id, material_type_id, language, status FROM assets WHERE id IN (${q})`).bind(...part).all<any>(),
      db.prepare(`SELECT asset_id, brand_id FROM asset_brands WHERE asset_id IN (${q})`).bind(...part).all<any>(),
      db.prepare(`SELECT asset_id, country_code FROM asset_countries WHERE asset_id IN (${q})`).bind(...part).all<any>(),
      db.prepare(`SELECT asset_id, label_id FROM asset_labels WHERE asset_id IN (${q})`).bind(...part).all<any>(),
      db.prepare(`SELECT asset_id, material_type_id FROM asset_material_types WHERE asset_id IN (${q}) ORDER BY position`).bind(...part).all<any>().catch(() => ({ results: [] as any[] })),
    ])
    for (const a of assets.results || []) {
      out.set(a.id, { id: a.id, brand_id: a.brand_id, material_type_id: a.material_type_id, language: a.language, status: a.status, brands: [], countries: [], labels: [], categories: [] })
    }
    for (const r of brands.results || []) out.get(r.asset_id)?.brands.push(Number(r.brand_id))
    for (const r of countries.results || []) out.get(r.asset_id)?.countries.push(String(r.country_code))
    for (const r of labels.results || []) out.get(r.asset_id)?.labels.push(Number(r.label_id))
    for (const r of cats.results || []) out.get(r.asset_id)?.categories.push(Number(r.material_type_id))
    for (const snap of out.values()) if (!snap.categories.length && snap.material_type_id) snap.categories.push(Number(snap.material_type_id))
  })
  return ids.map((id) => out.get(id)).filter(Boolean) as Snapshot[]
}

function apply<T>(current: T[], change: ListChange<T> | undefined): T[] {
  if (!change) return current
  if (change.mode === 'set') return Array.from(new Set(change.values))
  if (change.mode === 'add') return Array.from(new Set([...current, ...change.values]))
  const drop = new Set(change.values)
  return current.filter((v) => !drop.has(v))
}

// Writes the full desired state of each material (used by update and undo).
async function write(db: D1Database, rows: Snapshot[], touched: { brands: boolean; countries: boolean; labels: boolean; fields: boolean; categories?: boolean }) {
  const stmts: D1PreparedStatement[] = []
  for (const r of rows) {
    if (touched.fields) {
      stmts.push(
        // No updated_at: re-classifying is not a new version (the digest's
        // "Actualizados" list is for new files and edited content).
        db.prepare('UPDATE assets SET brand_id = ?, material_type_id = ?, language = ?, status = ? WHERE id = ?')
          .bind(r.brand_id, r.material_type_id, r.language, r.status, r.id),
      )
    }
    if (touched.brands) {
      stmts.push(db.prepare('DELETE FROM asset_brands WHERE asset_id = ?').bind(r.id))
      for (const b of r.brands) stmts.push(db.prepare('INSERT OR IGNORE INTO asset_brands (asset_id, brand_id) VALUES (?, ?)').bind(r.id, b))
    }
    if (touched.countries) {
      stmts.push(db.prepare('DELETE FROM asset_countries WHERE asset_id = ?').bind(r.id))
      for (const cc of r.countries) stmts.push(db.prepare('INSERT OR IGNORE INTO asset_countries (asset_id, country_code) VALUES (?, ?)').bind(r.id, cc))
    }
    if (touched.categories) {
      stmts.push(db.prepare('DELETE FROM asset_material_types WHERE asset_id = ?').bind(r.id))
      r.categories.forEach((m, i) => stmts.push(db.prepare('INSERT OR IGNORE INTO asset_material_types (asset_id, material_type_id, position) VALUES (?, ?, ?)').bind(r.id, m, i)))
    }
    if (touched.labels) {
      stmts.push(db.prepare('DELETE FROM asset_labels WHERE asset_id = ?').bind(r.id))
      for (const l of r.labels) stmts.push(db.prepare('INSERT OR IGNORE INTO asset_labels (asset_id, label_id) VALUES (?, ?)').bind(r.id, l))
    }
  }
  // D1 batches run as one transaction each; keep them a reasonable size.
  await chunked(stmts, 400, async (part) => {
    await db.batch(part)
  })
}

export function registerV2Bulk(app: any) {
  app.post('/api/assets/bulk-update', async (c: any) => {
    const body = await c.req.json().catch(() => ({}))
    const ids = Array.from(new Set(ints(body.asset_ids))).slice(0, MAX)
    if (!ids.length) return c.json({ error: 'Elige al menos un material' }, 400)
    const raw = body.changes || {}
    const changes: Changes = {}
    if ('material_type_id' in raw) changes.material_type_id = raw.material_type_id === null || raw.material_type_id === '' ? null : Number(raw.material_type_id) || null
    if (raw.language !== undefined) {
      if (!LANGS.has(String(raw.language))) return c.json({ error: 'Idioma no válido' }, 400)
      changes.language = String(raw.language)
    }
    if (raw.status !== undefined) {
      if (!['published', 'draft'].includes(raw.status)) return c.json({ error: 'Estado no válido' }, 400)
      changes.status = raw.status
    }
    changes.brands = listChange(raw.brands, ints)
    changes.countries = listChange(raw.countries, codes)
    changes.labels = listChange(raw.labels, ints)
    changes.categories = listChange(raw.categories, ints)
    if (changes.brands?.mode === 'set' && !changes.brands.values.length) return c.json({ error: 'Un material necesita al menos una línea' }, 400)

    const before = await snapshot(c.env.DB, ids)
    const after: Snapshot[] = before.map((s) => {
      const next: Snapshot = { ...s, brands: apply(s.brands, changes.brands), countries: apply(s.countries, changes.countries), labels: apply(s.labels, changes.labels) }
      if ('material_type_id' in changes) {
        next.material_type_id = changes.material_type_id ?? null
        next.categories = next.material_type_id ? [next.material_type_id] : []
      }
      if (changes.categories) {
        next.categories = apply(s.categories, changes.categories)
        next.material_type_id = next.categories.includes(Number(s.material_type_id)) ? s.material_type_id : next.categories[0] ?? null
        if (next.material_type_id && next.categories[0] !== next.material_type_id) next.categories = [next.material_type_id, ...next.categories.filter((x) => x !== next.material_type_id)]
      }
      if (changes.language) next.language = changes.language
      if (changes.status) next.status = changes.status
      if (changes.brands) {
        if (!next.brands.length) next.brands = s.brands.length ? s.brands : s.brand_id ? [s.brand_id] : []
        next.brand_id = next.brands.includes(Number(s.brand_id)) ? s.brand_id : next.brands[0] ?? null
      }
      return next
    })
    const touched = {
      fields: 'material_type_id' in changes || !!changes.categories || !!changes.language || !!changes.status || !!changes.brands,
      categories: 'material_type_id' in changes || !!changes.categories,
      brands: !!changes.brands,
      countries: !!changes.countries,
      labels: !!changes.labels,
    }
    if (!touched.fields && !touched.countries && !touched.labels && !touched.categories) return c.json({ error: 'No hay cambios que aplicar' }, 400)
    await write(c.env.DB, after, touched)
    return c.json({ updated: after.length, undo: { touched, rows: before } })
  })

  app.post('/api/assets/bulk-restore', async (c: any) => {
    const body = await c.req.json().catch(() => ({}))
    const undo = body.undo || {}
    const rows: Snapshot[] = (Array.isArray(undo.rows) ? undo.rows : []).slice(0, MAX).map((r: any) => ({
      id: Number(r.id),
      brand_id: r.brand_id == null ? null : Number(r.brand_id),
      material_type_id: r.material_type_id == null ? null : Number(r.material_type_id),
      language: r.language == null ? null : String(r.language),
      status: r.status === 'draft' ? 'draft' : 'published',
      brands: ints(r.brands),
      countries: codes(r.countries),
      labels: ints(r.labels),
      categories: ints(r.categories),
    })).filter((r: Snapshot) => Number.isInteger(r.id) && r.id > 0)
    if (!rows.length) return c.json({ error: 'Nada que deshacer' }, 400)
    const t = undo.touched || {}
    await write(c.env.DB, rows, { fields: !!t.fields, brands: !!t.brands, countries: !!t.countries, labels: !!t.labels, categories: !!t.categories })
    return c.json({ restored: rows.length })
  })
}
