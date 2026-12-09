// v2: people (users with filters and zones), roles with permissions,
// regions and countries, material targeting (included countries, private
// audiences), invitation links, "Ver como usuario", area-manager metrics and
// the classification export. Registered after the session middleware, which
// already checks the permission each path needs (see requiredAccess).
//
// Tables: migrations/0011_v2_countries_roles.sql and 0012_v2_user_roles.sql.

import * as XLSX from 'xlsx'
import {
  PERMISSIONS,
  can,
  hashPassword,
  randomPassword,
  randomToken,
  sha256Hex,
  createViewAsToken,
  viewAsCookie,
  type SessionUser,
} from './security'

type Ctx = any
type Helpers = {
  startSession: (c: Ctx, userId: number, remember: boolean) => Promise<string>
  buildSessionUser: (c: Ctx, userId: number) => Promise<SessionUser | null>
  publicUserPayload: (user: any) => any
}

const CLASSIC_ROLES = ['admin', 'marketing', 'distributor', 'agency']
const ZONE_ROLES = ['distributor', 'agency'] // what an area manager may create or edit
const INVITE_DAYS = 7

export const PERMISSION_LABELS: Record<string, { es: string; help: string }> = {
  'catalog.all': { es: 'Ver todo el catálogo', help: 'Todos los materiales, sin filtro de línea, país ni borradores.' },
  'assets.manage': { es: 'Subir y editar materiales', help: 'Incluye kits y miniaturas.' },
  'assets.delete': { es: 'Borrar materiales', help: '' },
  'taxonomy.manage': { es: 'Gestionar líneas, categorías y países', help: 'Líneas de producto, categorías, etiquetas, regiones y países.' },
  'users.view': { es: 'Ver usuarios', help: '' },
  'users.manage': { es: 'Gestionar usuarios y accesos', help: 'Crear, editar, activar y enviar enlaces de invitación.' },
  'roles.manage': { es: 'Gestionar roles', help: 'Crear roles y elegir sus permisos.' },
  'analytics.view': { es: 'Ver métricas', help: 'Accesos, descargas y materiales más vistos.' },
  'comms.manage': { es: 'Gestionar emails', help: 'Resumen de novedades, Mailchimp y avisos.' },
  'users.view_as': { es: 'Ver como usuario', help: 'Ver el catálogo exactamente como lo ve otro usuario.' },
}

// ---------------- helpers ----------------
const json = <T>(v: unknown, fallback: T): T => {
  try {
    const parsed = JSON.parse(String(v))
    return (parsed ?? fallback) as T
  } catch {
    return fallback
  }
}

async function loadGeo(db: D1Database) {
  const [{ results: regions }, { results: countries }] = await Promise.all([
    db.prepare('SELECT code, name_es, name_en, sort FROM regions ORDER BY sort').all<any>(),
    db.prepare('SELECT code, name_es, name_en, region_code, sort FROM countries ORDER BY name_es').all<any>(),
  ])
  return { regions: regions || [], countries: countries || [] }
}

// Keeps the classic region/country fields in step, so production code and
// exports that still read them stay correct.
function legacyFields(codes: string[], geo: { regions: any[]; countries: any[] }) {
  const set = new Set(codes)
  const all = geo.countries.length > 0 && geo.countries.every((c) => set.has(c.code))
  const regions = all
    ? ['GLOBAL', ...geo.regions.map((r) => r.code)]
    : geo.regions.filter((r) => geo.countries.some((c) => c.region_code === r.code && set.has(c.code))).map((r) => r.code)
  const names = geo.countries.filter((c) => set.has(c.code)).map((c) => c.name_es)
  return { region: regions.length ? JSON.stringify(regions) : null, country: all ? null : names.length && names.length <= 4 ? names.join(', ') : null }
}

function cleanCodes(value: unknown, geo: { countries: any[] }): string[] {
  const valid = new Set(geo.countries.map((c) => c.code))
  return Array.isArray(value) ? Array.from(new Set(value.map(String).filter((c) => valid.has(c)))) : []
}

async function roleRows(db: D1Database) {
  const { results } = await db.prepare('SELECT * FROM roles ORDER BY sort, name').all<any>()
  return (results || []).map((r: any) => ({ ...r, permissions: json<string[]>(r.permissions, []), system: r.system === 1 }))
}

function legacyRoleFor(permissions: string[], scope: string) {
  if (permissions.includes('roles.manage') && scope === 'all') return 'admin'
  if (permissions.includes('catalog.all')) return 'marketing'
  return 'distributor'
}

async function peopleRows(db: D1Database) {
  const [{ results: users }, { results: roles }, { results: uc }, { results: st }] = await Promise.all([
    db.prepare(`SELECT id, email, name, role, region, country, language, distributor, brands_access, active, created_at, last_login FROM users`).all<any>(),
    db.prepare('SELECT user_id, role_key FROM user_roles').all<any>(),
    db.prepare('SELECT user_id, country_code FROM user_countries').all<any>(),
    db.prepare('SELECT user_id, material_languages FROM user_state').all<any>(),
  ])
  const roleOf = new Map((roles || []).map((r: any) => [r.user_id, r.role_key]))
  const countriesOf = new Map<number, string[]>()
  for (const r of uc || []) {
    const list = countriesOf.get(r.user_id) || []
    list.push(r.country_code)
    countriesOf.set(r.user_id, list)
  }
  const langsOf = new Map((st || []).map((r: any) => [r.user_id, json<string[]>(r.material_languages, [])]))
  return (users || []).map((u: any) => ({
    id: u.id,
    email: u.email,
    name: u.name,
    role: roleOf.get(u.id) || u.role,
    legacy_role: u.role,
    region: u.region,
    country_text: u.country,
    language: u.language,
    distributor: u.distributor,
    brands_access: json<number[]>(u.brands_access, []).map(Number),
    active: u.active === 1,
    created_at: u.created_at,
    last_login: u.last_login,
    countries: countriesOf.get(u.id) || [],
    material_languages: langsOf.get(u.id) || [],
  }))
}

function zoneCountries(actor: SessionUser) {
  return actor.scope === 'zone' ? new Set(actor.countries) : null
}

function visibleToActor(actor: SessionUser, person: any) {
  const zone = zoneCountries(actor)
  if (!zone) return true
  return ZONE_ROLES.includes(person.role) && person.countries.some((c: string) => zone.has(c))
}

async function saveCountries(db: D1Database, table: 'user_countries' | 'asset_countries', idCol: string, id: number, codes: string[]) {
  await db.prepare(`DELETE FROM ${table} WHERE ${idCol} = ?`).bind(id).run()
  for (let i = 0; i < codes.length; i += 50) {
    const chunk = codes.slice(i, i + 50)
    await db.prepare(`INSERT OR IGNORE INTO ${table} (${idCol}, country_code) VALUES ${chunk.map(() => '(?, ?)').join(',')}`).bind(...chunk.flatMap((c) => [id, c])).run()
  }
}

async function createInvitation(c: Ctx, userId: number, actorId: number) {
  const token = randomToken(24)
  await c.env.DB.prepare(`
    INSERT INTO invitations (token_hash, user_id, created_by, expires_at) VALUES (?, ?, ?, datetime('now', '+${INVITE_DAYS} days'))
  `).bind(await sha256Hex(token), userId, actorId).run()
  return `${new URL(c.req.url).origin}/invite/${token}`
}

async function findInvitation(c: Ctx, token: string) {
  if (!token || token.length < 20) return null
  return c.env.DB.prepare(`
    SELECT i.id, i.user_id, u.name, u.email FROM invitations i JOIN users u ON u.id = i.user_id
    WHERE i.token_hash = ? AND i.used_at IS NULL AND i.expires_at > datetime('now') AND u.active = 1
  `).bind(await sha256Hex(token)).first()
}

// The real account behind a request (the admin during "view as").
async function actorOf(c: Ctx, h: Helpers): Promise<SessionUser> {
  const user: SessionUser = c.get('user')
  return user.impersonatedBy ? ((await h.buildSessionUser(c, user.impersonatedBy.id)) as SessionUser) : user
}

export function registerV2People(app: any, h: Helpers) {
  // ---------------- regions and countries ----------------
  app.get('/api/geo', async (c: Ctx) => {
    const geo = await loadGeo(c.env.DB)
    return c.json({
      regions: geo.regions.map((r) => ({ ...r, countries: geo.countries.filter((x) => x.region_code === r.code) })),
    })
  })

  app.put('/api/geo/countries/:code', async (c: Ctx) => {
    const code = c.req.param('code').toUpperCase()
    const body = await c.req.json().catch(() => ({}))
    const region = await c.env.DB.prepare('SELECT code FROM regions WHERE code = ?').bind(body.region_code).first()
    if (!region) return c.json({ error: 'Región no válida' }, 400)
    await c.env.DB.prepare('UPDATE countries SET region_code = ?, name_es = COALESCE(?, name_es), name_en = COALESCE(?, name_en) WHERE code = ?')
      .bind(body.region_code, body.name_es || null, body.name_en || null, code).run()
    return c.json({ success: true })
  })

  app.post('/api/geo/countries', async (c: Ctx) => {
    const body = await c.req.json().catch(() => ({}))
    const code = String(body.code || '').toUpperCase().trim()
    if (!/^[A-Z]{2}$/.test(code) || !body.name_es || !body.region_code) return c.json({ error: 'Código de 2 letras, nombre y región son obligatorios' }, 400)
    const region = await c.env.DB.prepare('SELECT code FROM regions WHERE code = ?').bind(body.region_code).first()
    if (!region) return c.json({ error: 'Región no válida' }, 400)
    const existing = await c.env.DB.prepare('SELECT c.name_es, r.name_es AS region FROM countries c LEFT JOIN regions r ON r.code = c.region_code WHERE c.code = ?').bind(code).first<any>()
    if (existing) return c.json({ error: `El código ${code} ya existe: ${existing.name_es} (${existing.region || 'sin región'})` }, 409)
    await c.env.DB.prepare('INSERT INTO countries (code, name_es, name_en, region_code) VALUES (?, ?, ?, ?)')
      .bind(code, String(body.name_es).trim(), String(body.name_en || body.name_es).trim(), body.region_code).run()
    return c.json({ success: true })
  })

  app.put('/api/geo/regions/:code', async (c: Ctx) => {
    const body = await c.req.json().catch(() => ({}))
    if (!body.name_es) return c.json({ error: 'El nombre es obligatorio' }, 400)
    await c.env.DB.prepare('UPDATE regions SET name_es = ?, name_en = ? WHERE code = ?').bind(body.name_es, body.name_en || body.name_es, c.req.param('code')).run()
    return c.json({ success: true })
  })

  // ---------------- roles ----------------
  app.get('/api/roles', async (c: Ctx) => {
    const [roles, { results: counts }] = await Promise.all([
      roleRows(c.env.DB),
      c.env.DB.prepare('SELECT COALESCE(ur.role_key, u.role) AS role, COUNT(*) AS n FROM users u LEFT JOIN user_roles ur ON ur.user_id = u.id GROUP BY 1').all<any>(),
    ])
    const n = new Map((counts || []).map((r: any) => [r.role, r.n]))
    return c.json({
      roles: roles.map((r: any) => ({ ...r, users: n.get(r.key) || 0 })),
      permissions: PERMISSIONS.map((key) => ({ key, ...PERMISSION_LABELS[key] })),
    })
  })

  function cleanRoleBody(body: any) {
    const permissions = Array.isArray(body.permissions) ? body.permissions.filter((p: string) => (PERMISSIONS as readonly string[]).includes(p)) : []
    const scope = body.scope === 'zone' ? 'zone' : 'all'
    return { name: String(body.name || '').trim(), description: String(body.description || '').trim() || null, permissions, scope }
  }

  app.post('/api/roles', async (c: Ctx) => {
    const r = cleanRoleBody(await c.req.json().catch(() => ({})))
    if (!r.name) return c.json({ error: 'El rol necesita un nombre' }, 400)
    const base = r.name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || 'rol'
    let key = base
    for (let i = 2; await c.env.DB.prepare('SELECT 1 FROM roles WHERE key = ?').bind(key).first(); i++) key = `${base}_${i}`
    await c.env.DB.prepare('INSERT INTO roles (key, name, description, permissions, scope, system, sort, legacy_role) VALUES (?, ?, ?, ?, ?, 0, 50, ?)')
      .bind(key, r.name, r.description, JSON.stringify(r.permissions), r.scope, legacyRoleFor(r.permissions, r.scope)).run()
    return c.json({ success: true, key })
  })

  app.put('/api/roles/:key', async (c: Ctx) => {
    const key = c.req.param('key')
    const existing: any = await c.env.DB.prepare('SELECT key, system FROM roles WHERE key = ?').bind(key).first()
    if (!existing) return c.json({ error: 'Rol no encontrado' }, 404)
    const r = cleanRoleBody(await c.req.json().catch(() => ({})))
    if (!r.name) return c.json({ error: 'El rol necesita un nombre' }, 400)
    // The administrator role always keeps every permission (no lock-outs).
    if (key === 'admin') {
      r.permissions = [...PERMISSIONS]
      r.scope = 'all'
    }
    await c.env.DB.prepare('UPDATE roles SET name = ?, description = ?, permissions = ?, scope = ?, legacy_role = ? WHERE key = ?')
      .bind(r.name, r.description, JSON.stringify(r.permissions), r.scope, CLASSIC_ROLES.includes(key) ? key : legacyRoleFor(r.permissions, r.scope), key).run()
    return c.json({ success: true })
  })

  app.delete('/api/roles/:key', async (c: Ctx) => {
    const key = c.req.param('key')
    const role: any = await c.env.DB.prepare('SELECT system FROM roles WHERE key = ?').bind(key).first()
    if (!role) return c.json({ error: 'Rol no encontrado' }, 404)
    if (role.system === 1) return c.json({ error: 'Los roles básicos no se pueden borrar' }, 400)
    const used = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM user_roles WHERE role_key = ?').bind(key).first()
    if (Number(used?.n) > 0) return c.json({ error: `Hay ${used.n} usuario(s) con este rol. Cámbialos antes de borrarlo.` }, 400)
    await c.env.DB.prepare('DELETE FROM roles WHERE key = ?').bind(key).run()
    return c.json({ success: true })
  })

  // ---------------- people ----------------
  app.get('/api/people', async (c: Ctx) => {
    const actor = await actorOf(c, h)
    const [people, roles] = await Promise.all([peopleRows(c.env.DB), roleRows(c.env.DB)])
    const zoneRoles = new Set(roles.filter((r: any) => r.scope === 'zone').map((r: any) => r.key))
    const managers = people.filter((p) => zoneRoles.has(p.role) && p.active)
    const list = people
      .filter((p) => visibleToActor(actor, p))
      .map((p) => ({ ...p, managers: managers.filter((m) => m.id !== p.id && m.countries.some((cc: string) => p.countries.includes(cc))).map((m) => m.id) }))
    return c.json({
      people: list,
      managers: managers.map((m) => ({ id: m.id, name: m.name, countries: m.countries })),
      scope: actor.scope,
      zone: actor.scope === 'zone' ? actor.countries : null,
      canManage: can(actor, 'users.manage'),
      canViewAs: can(actor, 'users.view_as'),
      allowedRoles: actor.scope === 'zone' ? ZONE_ROLES : roles.map((r: any) => r.key),
    })
  })

  async function applyPerson(c: Ctx, actor: SessionUser, id: number | null, body: any) {
    const geo = await loadGeo(c.env.DB)
    const roles = await roleRows(c.env.DB)
    const zone = zoneCountries(actor)
    const role = body.role !== undefined ? String(body.role) : undefined
    if (role !== undefined) {
      if (!roles.some((r: any) => r.key === role)) return { error: 'Rol no válido' }
      if (zone && !ZONE_ROLES.includes(role)) return { error: 'Solo puedes asignar los roles Distribuidor o Agencia' }
      if (id === actor.id && role !== actor.role) return { error: 'No puedes cambiar tu propio rol' }
    }
    let countries = body.countries !== undefined ? cleanCodes(body.countries, geo) : undefined
    if (countries !== undefined && zone) {
      // An area manager only changes the countries of their own zone.
      const current: string[] = id
        ? ((await c.env.DB.prepare('SELECT country_code FROM user_countries WHERE user_id = ?').bind(id).all()).results || []).map((r: any) => r.country_code)
        : []
      countries = Array.from(new Set([...current.filter((cc) => !zone.has(cc)), ...countries.filter((cc) => zone.has(cc))]))
      if (!countries.some((cc) => zone.has(cc))) return { error: 'El usuario debe tener al menos un país de tu zona' }
    }

    const fields: Record<string, unknown> = {}
    if (body.name !== undefined) fields.name = String(body.name).trim()
    if (body.email !== undefined) fields.email = String(body.email).trim().toLowerCase()
    if (body.language !== undefined) fields.language = body.language === 'ESP' ? 'ESP' : 'ENG'
    if (body.distributor !== undefined) fields.distributor = String(body.distributor || '').trim() || null
    if (body.brands_access !== undefined) fields.brands_access = JSON.stringify(Array.isArray(body.brands_access) ? body.brands_access.map(Number).filter(Boolean) : [])
    if (body.active !== undefined) fields.active = body.active ? 1 : 0
    if (role !== undefined) fields.role = CLASSIC_ROLES.includes(role) ? role : roles.find((r: any) => r.key === role)?.legacy_role || 'distributor'
    if (countries !== undefined) Object.assign(fields, legacyFields(countries, geo))
    if (fields.email !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(fields.email))) return { error: 'Email no válido' }

    if (id === null) {
      if (!fields.name || !fields.email) return { error: 'Nombre y email son obligatorios' }
      const exists = await c.env.DB.prepare('SELECT id FROM users WHERE lower(email) = ?').bind(fields.email).first()
      if (exists) return { error: 'Ya existe un usuario con ese email' }
      const password = body.password ? String(body.password).trim() : randomPassword()
      const result = await c.env.DB.prepare(`
        INSERT INTO users (email, password_hash, name, role, region, country, distributor, language, brands_access, active, last_password_change)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      `).bind(fields.email, await hashPassword(password), fields.name, fields.role || 'distributor', fields.region ?? null, fields.country ?? null,
        fields.distributor ?? null, fields.language || 'ENG', fields.brands_access || '[]', fields.active ?? 1).run()
      id = Number(result.meta.last_row_id)
    } else if (Object.keys(fields).length) {
      const keys = Object.keys(fields)
      await c.env.DB.prepare(`UPDATE users SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).bind(...keys.map((k) => fields[k]), id).run()
    }

    if (role !== undefined) {
      if (CLASSIC_ROLES.includes(role)) await c.env.DB.prepare('DELETE FROM user_roles WHERE user_id = ?').bind(id).run()
      else await c.env.DB.prepare('INSERT INTO user_roles (user_id, role_key) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET role_key = excluded.role_key').bind(id, role).run()
    }
    if (countries !== undefined) await saveCountries(c.env.DB, 'user_countries', 'user_id', id!, countries)
    if (body.material_languages !== undefined) {
      const langs = Array.isArray(body.material_languages) ? body.material_languages.map(String).filter((l: string) => /^[A-Z]{3}$/.test(l)) : []
      await c.env.DB.prepare(`
        INSERT INTO user_state (user_id, material_languages) VALUES (?, ?)
        ON CONFLICT(user_id) DO UPDATE SET material_languages = excluded.material_languages
      `).bind(id, JSON.stringify(langs)).run()
    }
    await c.env.DB.prepare("INSERT INTO activity_log (user_id, action, entity_type, entity_id, details) VALUES (?, ?, 'user', ?, ?)")
      .bind(actor.id, body.__new ? 'user_created' : 'user_updated', id, JSON.stringify({ fields: Object.keys(fields) })).run()
    return { id }
  }

  app.post('/api/people', async (c: Ctx) => {
    const actor = await actorOf(c, h)
    const body = await c.req.json().catch(() => ({}))
    if (zoneCountries(actor) && !Array.isArray(body.countries)) return c.json({ error: 'Elige al menos un país de tu zona' }, 400)
    const result: any = await applyPerson(c, actor, null, { role: 'distributor', ...body, __new: true })
    if (result.error) return c.json({ error: result.error }, 400)
    const inviteUrl = body.invite === false ? null : await createInvitation(c, result.id, actor.id)
    return c.json({ success: true, id: result.id, invite_url: inviteUrl, invite_days: INVITE_DAYS })
  })

  app.put('/api/people/:id', async (c: Ctx) => {
    const actor = await actorOf(c, h)
    const id = Number(c.req.param('id'))
    const person = (await peopleRows(c.env.DB)).find((p) => p.id === id)
    if (!person || !visibleToActor(actor, person)) return c.json({ error: 'Usuario no encontrado' }, 404)
    const result: any = await applyPerson(c, actor, id, await c.req.json().catch(() => ({})))
    if (result.error) return c.json({ error: result.error }, 400)
    return c.json({ success: true })
  })

  app.post('/api/people/:id/invite', async (c: Ctx) => {
    const actor = await actorOf(c, h)
    const id = Number(c.req.param('id'))
    const person = (await peopleRows(c.env.DB)).find((p) => p.id === id)
    if (!person || !visibleToActor(actor, person)) return c.json({ error: 'Usuario no encontrado' }, 404)
    if (!person.active) return c.json({ error: 'Activa el usuario antes de invitarlo' }, 400)
    return c.json({ success: true, invite_url: await createInvitation(c, id, actor.id), invite_days: INVITE_DAYS })
  })

  // ---------------- invitation links (public) ----------------
  app.get('/api/public/invite/:token', async (c: Ctx) => {
    const inv: any = await findInvitation(c, c.req.param('token'))
    if (!inv) return c.json({ valid: false })
    return c.json({ valid: true, name: inv.name, email: inv.email })
  })

  app.post('/api/public/invite/:token', async (c: Ctx) => {
    if (!c.env.SESSION_SECRET) return c.json({ success: false, message: 'El acceso no está disponible ahora mismo' }, 503)
    const inv: any = await findInvitation(c, c.req.param('token'))
    if (!inv) return c.json({ success: false, message: 'El enlace ha caducado o ya se ha usado. Pide uno nuevo.' }, 400)
    const { password } = await c.req.json().catch(() => ({}))
    const pw = String(password || '').trim()
    if (pw.length < 8 || pw.includes(' ')) return c.json({ success: false, message: 'La contraseña debe tener al menos 8 caracteres y sin espacios.' }, 400)
    await c.env.DB.prepare("UPDATE users SET password_hash = ?, last_password_change = datetime('now'), last_login = datetime('now') WHERE id = ?").bind(await hashPassword(pw), inv.user_id).run()
    await c.env.DB.prepare("UPDATE invitations SET used_at = datetime('now') WHERE id = ?").bind(inv.id).run()
    await c.env.DB.prepare("INSERT INTO password_history (user_id, old_password, new_password, changed_by) VALUES (?, NULL, '[cifrada]', ?)").bind(inv.user_id, inv.user_id).run().catch(() => {})
    await c.env.DB.prepare("INSERT INTO activity_log (user_id, action, details) VALUES (?, 'invitation_accepted', ?)").bind(inv.user_id, JSON.stringify({ invitation: inv.id })).run()
    const token = await h.startSession(c, inv.user_id, true)
    const user = await h.buildSessionUser(c, inv.user_id)
    return c.json({ success: true, token, user: h.publicUserPayload({ ...user, brands_access: user?.brandsAccess }) })
  })

  // ---------------- "Ver como usuario" ----------------
  app.post('/api/admin/view-as/:id', async (c: Ctx) => {
    const actor = await actorOf(c, h)
    const id = Number(c.req.param('id'))
    const person = (await peopleRows(c.env.DB)).find((p) => p.id === id)
    if (!person || !person.active || person.id === actor.id || !visibleToActor(actor, person)) return c.json({ error: 'No puedes ver como este usuario' }, 403)
    if (['admin'].includes(person.role) && actor.role !== 'admin') return c.json({ error: 'No puedes ver como un administrador' }, 403)
    c.header('Set-Cookie', viewAsCookie(await createViewAsToken(c.env.SESSION_SECRET, id, actor.id)))
    await c.env.DB.prepare("INSERT INTO activity_log (user_id, action, entity_type, entity_id) VALUES (?, 'view_as', 'user', ?)").bind(actor.id, id).run()
    return c.json({ success: true, redirect: '/catalog-v2' })
  })

  app.post('/api/auth/view-as/stop', (c: Ctx) => {
    c.header('Set-Cookie', viewAsCookie(null))
    return c.json({ success: true })
  })

  // ---------------- material targeting ----------------
  app.get('/api/assets/:id/targeting', async (c: Ctx) => {
    const actor = await actorOf(c, h)
    if (!can(actor, 'assets.manage')) return c.json({ error: 'Forbidden' }, 403)
    const id = Number(c.req.param('id'))
    const [asset, { results: cs }, { results: aud }] = await Promise.all([
      c.env.DB.prepare('SELECT id, visibility, region FROM assets WHERE id = ?').bind(id).first(),
      c.env.DB.prepare('SELECT country_code FROM asset_countries WHERE asset_id = ?').bind(id).all(),
      c.env.DB.prepare('SELECT u.id, u.name, u.email FROM asset_audience a JOIN users u ON u.id = a.user_id WHERE a.asset_id = ?').bind(id).all(),
    ])
    if (!asset) return c.json({ error: 'Not found' }, 404)
    return c.json({ countries: (cs || []).map((r: any) => r.country_code), visibility: asset.visibility || 'public', audience: aud || [] })
  })

  app.put('/api/assets/:id/targeting', async (c: Ctx) => {
    const id = Number(c.req.param('id'))
    const body = await c.req.json().catch(() => ({}))
    const geo = await loadGeo(c.env.DB)
    const countries = cleanCodes(body.countries, geo)
    const visibility = body.visibility === 'private' ? 'private' : 'public'
    const audience = Array.isArray(body.audience) ? Array.from(new Set(body.audience.map(Number).filter(Boolean))) : []
    if (visibility === 'public' && !countries.length) return c.json({ error: 'Elige al menos un país' }, 400)
    if (visibility === 'private' && !audience.length) return c.json({ error: 'Elige al menos un usuario para un material privado' }, 400)
    await saveCountries(c.env.DB, 'asset_countries', 'asset_id', id, countries)
    await c.env.DB.prepare('DELETE FROM asset_audience WHERE asset_id = ?').bind(id).run()
    for (const userId of audience) await c.env.DB.prepare('INSERT OR IGNORE INTO asset_audience (asset_id, user_id) VALUES (?, ?)').bind(id, userId).run()
    const legacy = legacyFields(countries, geo)
    await c.env.DB.prepare("UPDATE assets SET visibility = ?, region = ?, country = ?, updated_at = datetime('now') WHERE id = ?")
      .bind(visibility, legacy.region, legacy.country, id).run()
    return c.json({ success: true })
  })

  // ---------------- area-manager metrics ----------------
  app.get('/api/admin/zone-stats', async (c: Ctx) => {
    const actor = await actorOf(c, h)
    const days = Math.min(Math.max(Number(c.req.query('days')) || 30, 1), 365)
    const [people, roles, geo] = await Promise.all([peopleRows(c.env.DB), roleRows(c.env.DB), loadGeo(c.env.DB)])
    const zoneRoleKeys = new Set(roles.filter((r: any) => r.scope === 'zone').map((r: any) => r.key))
    const managers = people.filter((p) => zoneRoleKeys.has(p.role) && p.active)

    let zone: Set<string> | null = zoneCountries(actor)
    let manager = null
    if (!zone && c.req.query('manager')) {
      manager = managers.find((m) => m.id === Number(c.req.query('manager')))
      if (manager) zone = new Set(manager.countries)
    }
    const audience = people.filter((p) => ZONE_ROLES.includes(p.role) && (!zone || p.countries.some((cc: string) => zone!.has(cc))))
    const ids = new Set(audience.map((p) => p.id))
    const since = `datetime('now', '-${days} days')`
    const [{ results: events }, { results: logins }] = await Promise.all([
      c.env.DB.prepare(`SELECT event_type, asset_id, asset_title, user_id, date(timestamp) AS day FROM analytics_events WHERE timestamp >= ${since} AND event_type IN ('view','download')`).all<any>(),
      c.env.DB.prepare(`SELECT user_id, date(created_at) AS day FROM activity_log WHERE action = 'login' AND created_at >= ${since}`).all<any>(),
    ])
    const ev = (events || []).filter((e: any) => ids.has(e.user_id))
    const lg = (logins || []).filter((l: any) => ids.has(l.user_id))

    const per = new Map<number, { downloads: number; views: number; logins: number }>()
    const bump = (id: number, k: 'downloads' | 'views' | 'logins') => {
      const r = per.get(id) || { downloads: 0, views: 0, logins: 0 }
      r[k]++
      per.set(id, r)
    }
    ev.forEach((e: any) => bump(e.user_id, e.event_type === 'download' ? 'downloads' : 'views'))
    lg.forEach((l: any) => bump(l.user_id, 'logins'))

    const top = (type: string) => {
      const m = new Map<number, { asset_id: number; title: string; n: number }>()
      ev.filter((e: any) => e.event_type === type).forEach((e: any) => {
        const r = m.get(e.asset_id) || { asset_id: e.asset_id, title: e.asset_title, n: 0 }
        r.n++
        m.set(e.asset_id, r)
      })
      return [...m.values()].sort((a, b) => b.n - a.n).slice(0, 10)
    }
    const daily = new Map<string, { day: string; downloads: number; views: number; logins: number }>()
    const dayRow = (d: string) => daily.get(d) || daily.set(d, { day: d, downloads: 0, views: 0, logins: 0 }).get(d)!
    ev.forEach((e: any) => dayRow(e.day)[e.event_type === 'download' ? 'downloads' : 'views']++)
    lg.forEach((l: any) => dayRow(l.day).logins++)

    const countryName = new Map(geo.countries.map((x) => [x.code, x.name_es]))
    const byCountry = new Map<string, { code: string; name: string; users: number; downloads: number }>()
    for (const p of audience) {
      for (const cc of p.countries.filter((x: string) => !zone || zone.has(x))) {
        const r = byCountry.get(cc) || { code: cc, name: countryName.get(cc) || cc, users: 0, downloads: 0 }
        r.users++
        r.downloads += per.get(p.id)?.downloads || 0
        byCountry.set(cc, r)
      }
    }
    const byUser = audience
      .map((p) => ({ id: p.id, name: p.name, email: p.email, distributor: p.distributor, active: p.active, last_login: p.last_login, countries: p.countries, ...(per.get(p.id) || { downloads: 0, views: 0, logins: 0 }) }))
      .sort((a, b) => b.downloads + b.views + b.logins - (a.downloads + a.views + a.logins))

    // "Tu zona de un vistazo": who hasn't come in for 30 days, and new
    // materials (30 days) for the zone that nobody in it has downloaded yet.
    const DAY = 86400000
    const parseTs = (v: any) => (v ? Date.parse(String(v).replace(' ', 'T') + (/[zZ+]/.test(String(v)) ? '' : 'Z')) : NaN)
    const asleep = audience
      .filter((p) => p.active)
      .map((p) => ({ id: p.id, name: p.name, email: p.email, distributor: p.distributor, countries: p.countries, last_login: p.last_login, ts: parseTs(p.last_login) }))
      .filter((p) => !Number.isFinite(p.ts) || Date.now() - p.ts > 30 * DAY)
      .sort((a, b) => (Number.isFinite(a.ts) ? a.ts : 0) - (Number.isFinite(b.ts) ? b.ts : 0))
      .map(({ ts, ...p }) => ({ ...p, never: !Number.isFinite(ts) }))
    const [{ results: fresh }, { results: freshCountries }, { results: freshDownloads }] = await Promise.all([
      c.env.DB.prepare(`SELECT id, title, original_filename, thumbnail_url, created_at FROM assets WHERE status != 'draft' AND COALESCE(visibility, 'public') != 'private' AND created_at >= datetime('now', '-30 days') ORDER BY created_at DESC`).all<any>(),
      c.env.DB.prepare(`SELECT ac.asset_id, ac.country_code FROM asset_countries ac JOIN assets a ON a.id = ac.asset_id WHERE a.created_at >= datetime('now', '-30 days')`).all<any>(),
      c.env.DB.prepare(`SELECT DISTINCT asset_id, user_id FROM analytics_events WHERE event_type = 'download' AND timestamp >= datetime('now', '-30 days')`).all<any>(),
    ])
    const freshCc = new Map<number, string[]>()
    for (const r of freshCountries || []) freshCc.set(r.asset_id, [...(freshCc.get(r.asset_id) || []), r.country_code])
    const downloadedInZone = new Set((freshDownloads || []).filter((r: any) => ids.has(r.user_id)).map((r: any) => r.asset_id))
    const unseen = (fresh || [])
      .filter((a: any) => {
        const cc = freshCc.get(a.id) || []
        return !zone || !cc.length || cc.some((x) => zone!.has(x))
      })
      .filter((a: any) => !downloadedInZone.has(a.id))
      .map((a: any) => ({ id: a.id, title: a.title || a.original_filename, thumbnail_url: a.thumbnail_url, created_at: a.created_at }))

    return c.json({
      days,
      asleep,
      unseen,
      zone: zone ? [...zone] : null,
      manager: manager ? { id: manager.id, name: manager.name } : null,
      managers: actor.scope === 'all' ? managers.map((m) => ({ id: m.id, name: m.name })) : [],
      summary: {
        users: audience.length,
        activeUsers: byUser.filter((u) => u.logins || u.downloads || u.views).length,
        logins: lg.length,
        downloads: ev.filter((e: any) => e.event_type === 'download').length,
        views: ev.filter((e: any) => e.event_type === 'view').length,
      },
      byUser,
      topDownloads: top('download'),
      topViews: top('view'),
      byCountry: [...byCountry.values()].sort((a, b) => b.users - a.users),
      daily: [...daily.values()].sort((a, b) => a.day.localeCompare(b.day)),
    })
  })

  // ---------------- classification export (Excel to review) ----------------
  app.get('/api/admin/classification.xlsx', async (c: Ctx) => {
    const [people, geo, roles, { results: assets }, { results: links }, { results: brands }, { results: ac }] = await Promise.all([
      peopleRows(c.env.DB),
      loadGeo(c.env.DB),
      roleRows(c.env.DB),
      c.env.DB.prepare('SELECT id, title, original_filename, brand_id, region, language, status, visibility FROM assets ORDER BY id').all<any>(),
      c.env.DB.prepare('SELECT asset_id, brand_id FROM asset_brands').all<any>(),
      c.env.DB.prepare('SELECT id, display_name, active FROM brands').all<any>(),
      c.env.DB.prepare('SELECT asset_id, country_code FROM asset_countries').all<any>(),
    ])
    const brandName = new Map((brands || []).map((b: any) => [b.id, b.display_name]))
    const roleName = new Map(roles.map((r: any) => [r.key, r.name]))
    const cName = new Map(geo.countries.map((x) => [x.code, x.name_es]))
    const allCodes = geo.countries.map((x) => x.code)
    const describe = (codes: string[]) => {
      if (codes.length && allCodes.every((x) => codes.includes(x))) return 'Todos los países'
      const full = geo.regions.filter((r) => geo.countries.filter((x) => x.region_code === r.code).every((x) => codes.includes(x.code)))
      const rest = codes.filter((x) => !full.some((r) => geo.countries.some((k) => k.code === x && k.region_code === r.code)))
      return [...full.map((r) => `${r.name_es} (completa)`), ...rest.map((x) => cName.get(x) || x)].join(', ')
    }
    const excluded = (codes: string[]) => {
      const regs = new Set(geo.countries.filter((x) => codes.includes(x.code)).map((x) => x.region_code))
      return geo.countries.filter((x) => regs.has(x.region_code) && !codes.includes(x.code)).map((x) => x.name_es).join(', ')
    }
    const assetCountries = new Map<number, string[]>()
    for (const r of ac || []) {
      const l = assetCountries.get(r.asset_id) || []
      l.push(r.country_code)
      assetCountries.set(r.asset_id, l)
    }
    const assetLines = new Map<number, number[]>()
    for (const r of links || []) {
      const l = assetLines.get(r.asset_id) || []
      l.push(r.brand_id)
      assetLines.set(r.asset_id, l)
    }

    const usersSheet = people.map((p) => ({
      ID: p.id,
      Nombre: p.name,
      Email: p.email,
      Rol: roleName.get(p.role) || p.role,
      Distribuidor: p.distributor || '',
      Activo: p.active ? 'Sí' : 'No',
      'País (texto original)': p.country_text || '',
      'Región (original)': (json<string[]>(p.region, []) || []).join(', '),
      'Países asignados': describe(p.countries),
      'Nº países': p.countries.length,
      'Idiomas de materiales': p.material_languages.join(', '),
      Líneas: p.brands_access.map((b: number) => brandName.get(b) || b).join(', '),
      'Revisar (sí/no)': '',
      Comentarios: '',
    }))
    const assetsSheet = (assets || []).map((a: any) => {
      const codes = assetCountries.get(a.id) || []
      return {
        ID: a.id,
        Título: a.title || a.original_filename,
        Líneas: Array.from(new Set([a.brand_id, ...(assetLines.get(a.id) || [])].filter(Boolean))).map((b) => brandName.get(b) || b).join(', '),
        'Región (original)': (json<string[]>(a.region, []) || []).join(', '),
        'Países incluidos': a.visibility === 'private' ? 'Privado' : describe(codes),
        'Países excluidos (de sus regiones)': a.visibility === 'private' ? '' : excluded(codes),
        Idioma: a.language || '',
        Estado: a.status === 'draft' ? 'Borrador' : 'Publicado',
        'Revisar (sí/no)': '',
        Comentarios: '',
      }
    })
    const geoSheet = geo.countries.map((x) => ({ Región: geo.regions.find((r) => r.code === x.region_code)?.name_es || x.region_code, País: x.name_es, Código: x.code }))
      .sort((a, b) => a.Región.localeCompare(b.Región) || a.País.localeCompare(b.País))

    const wb = XLSX.utils.book_new()
    const add = (rows: any[], name: string, widths: number[]) => {
      const ws = XLSX.utils.json_to_sheet(rows)
      ws['!cols'] = widths.map((wch) => ({ wch }))
      ws['!autofilter'] = { ref: ws['!ref'] as string }
      XLSX.utils.book_append_sheet(wb, ws, name)
    }
    add(usersSheet, 'Usuarios', [6, 28, 32, 16, 24, 8, 26, 24, 50, 9, 14, 50, 12, 30])
    add(assetsSheet, 'Materiales', [6, 50, 30, 30, 50, 40, 8, 11, 12, 30])
    add(geoSheet, 'Regiones y países', [26, 26, 8])
    const buffer = XLSX.write(wb, { type: 'array', bookType: 'xlsx' })
    return new Response(buffer, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="clasificacion-usuarios-materiales-${new Date().toISOString().slice(0, 10)}.xlsx"`,
      },
    })
  })
}
