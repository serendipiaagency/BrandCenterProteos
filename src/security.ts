// Security primitives for the Brand Center: password hashing, signed
// session tokens, session cookies and asset access rules. Everything uses
// WebCrypto, which runs natively in Cloudflare Workers/Pages.

const encoder = new TextEncoder()

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  bytes.forEach((b) => { binary += String.fromCharCode(b) })
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((value.length + 3) % 4)
  const binary = atob(base64)
  return Uint8Array.from(binary, (ch) => ch.charCodeAt(0))
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]
  return diff === 0
}

export function randomToken(bytes = 32): string {
  const buf = new Uint8Array(bytes)
  crypto.getRandomValues(buf)
  return toBase64Url(buf)
}

// Readable random password (no 0/O/1/l/I) for admin resets and new users.
export function randomPassword(length = 14): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'
  const buf = new Uint32Array(length)
  crypto.getRandomValues(buf)
  return Array.from(buf, (n) => alphabet[n % alphabet.length]).join('')
}

// ---- Passwords: PBKDF2-SHA256, stored as pbkdf2$<iterations>$<salt>$<hash> ----
// 100k iterations is the maximum Workers' WebCrypto allows.
const PBKDF2_ITERATIONS = 100000

async function pbkdf2(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256)
  return new Uint8Array(bits)
}

export async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(16)
  crypto.getRandomValues(salt)
  const hash = await pbkdf2(password, salt, PBKDF2_ITERATIONS)
  return `pbkdf2$${PBKDF2_ITERATIONS}$${toBase64Url(salt)}$${toBase64Url(hash)}`
}

export function isHashedPassword(stored: unknown): boolean {
  return typeof stored === 'string' && stored.startsWith('pbkdf2$')
}

// `needsRehash` is true for legacy plain-text values: the caller re-saves
// them hashed after a successful login, so old accounts migrate on use.
export async function verifyPassword(password: string, stored: unknown): Promise<{ ok: boolean; needsRehash: boolean }> {
  if (typeof stored !== 'string' || !stored) return { ok: false, needsRehash: false }
  if (isHashedPassword(stored)) {
    const [, iterations, salt, hash] = stored.split('$')
    const derived = await pbkdf2(password, fromBase64Url(salt), Number(iterations))
    const ok = constantTimeEqual(derived, fromBase64Url(hash))
    return { ok, needsRehash: ok && Number(iterations) < PBKDF2_ITERATIONS }
  }
  // Legacy plain text (compared the way the old code did: trimmed).
  const ok = constantTimeEqual(encoder.encode(stored.trim()), encoder.encode(password.trim()))
  return { ok, needsRehash: ok }
}

// ---- Session tokens: v2.<userId>.<expiresAt>.<HMAC-SHA256 signature> ----
async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}

export async function createSessionToken(secret: string, userId: number, ttlSeconds: number): Promise<string> {
  const expiresAt = Math.floor(Date.now() / 1000) + ttlSeconds
  const payload = `v2.${userId}.${expiresAt}`
  const signature = await crypto.subtle.sign('HMAC', await hmacKey(secret), encoder.encode(payload))
  return `${payload}.${toBase64Url(new Uint8Array(signature))}`
}

// Returns the user id if the token is well-formed, correctly signed and
// not expired; null otherwise. crypto.subtle.verify is constant-time.
export async function verifySessionToken(secret: string, token: string | null | undefined): Promise<number | null> {
  if (!token || typeof token !== 'string') return null
  const parts = token.split('.')
  if (parts.length !== 4 || parts[0] !== 'v2') return null
  const [, uid, exp, sig] = parts
  if (!/^\d+$/.test(uid) || !/^\d+$/.test(exp)) return null
  if (Number(exp) < Math.floor(Date.now() / 1000)) return null
  let signature: Uint8Array
  try {
    signature = fromBase64Url(sig)
  } catch {
    return null
  }
  const valid = await crypto.subtle.verify('HMAC', await hmacKey(secret), signature, encoder.encode(`v2.${uid}.${exp}`))
  return valid ? Number(uid) : null
}

// ---- Session cookie (HttpOnly, so scripts can't read it; sent by the
// browser on <img>, <a download>, <iframe> requests to /api/files) ----
export const SESSION_COOKIE = 'bc_session'

export function sessionCookie(token: string, maxAgeSeconds: number | null): string {
  const parts = [`${SESSION_COOKIE}=${token}`, 'Path=/', 'HttpOnly', 'Secure', 'SameSite=Lax']
  if (maxAgeSeconds) parts.push(`Max-Age=${maxAgeSeconds}`)
  return parts.join('; ')
}

export function clearSessionCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`
}

export function readCookie(header: string | undefined | null, name: string): string | null {
  if (!header) return null
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=')
    if (key === name) return rest.join('=') || null
  }
  return null
}

// ---- Permissions (roles table; users.role holds the role key) ----
export const PERMISSIONS = [
  'catalog.all', // see every material (no line/country/draft filter)
  'assets.manage', // upload and edit materials, kits
  'assets.delete',
  'taxonomy.manage', // lines, categories, labels, regions and countries
  'users.view',
  'users.manage', // create/edit users, access, invitation links
  'roles.manage',
  'analytics.view',
  'comms.manage', // emails, Mailchimp, digest
  'users.view_as', // "Ver como usuario"
] as const
export type Permission = (typeof PERMISSIONS)[number]

export type SessionUser = {
  id: number
  email: string
  name: string
  role: string
  region: string | null
  country: string | null
  language: string | null
  brandsAccess: number[]
  regions: string[]
  // v2: countries the user covers, role permissions and scope, material
  // languages shown by default, and who is viewing as this user.
  countries: string[]
  permissions: string[]
  scope: 'all' | 'zone'
  materialLanguages: string[]
  impersonatedBy?: { id: number; name: string } | null
}

export function can(user: SessionUser | null | undefined, permission: Permission): boolean {
  return !!user && user.permissions.includes(permission)
}

// Kept for older call sites: "staff" = sees the whole catalog.
export function isStaff(user: SessionUser | null | undefined): boolean {
  return can(user, 'catalog.all')
}

export function parseRegions(value: unknown): string[] {
  if (!value) return []
  try {
    const parsed = JSON.parse(String(value))
    return Array.isArray(parsed) ? parsed.map(String) : [String(parsed)]
  } catch {
    return [String(value)]
  }
}

// What a user can see. `targeting` (from loadTargeting) adds the v2 rules:
// included countries and private audiences. Without it, the legacy region
// rule applies.
export type Targeting = {
  countries: Map<number, string[]>
  audience: Map<number, number[]>
  countryRegion: Map<string, string>
}

export function canSeeAsset(
  user: SessionUser,
  asset: { id?: number; brand_id?: number | null; region?: string | null; status?: string | null; visibility?: string | null },
  secondaryBrandIds: number[] = [],
  targeting?: Targeting | null,
): boolean {
  if (isStaff(user)) return true
  if (asset.status === 'draft') return false

  // Private: only the chosen users, whatever their lines or countries.
  if (asset.visibility === 'private') {
    return !!targeting && asset.id !== undefined && (targeting.audience.get(asset.id) || []).includes(user.id)
  }

  if (!user.brandsAccess.length) return false
  const brands = new Set<number>(secondaryBrandIds)
  if (asset.brand_id) brands.add(Number(asset.brand_id))
  if (!Array.from(brands).some((id) => user.brandsAccess.includes(id))) return false

  const assetCountries = targeting && asset.id !== undefined ? targeting.countries.get(asset.id) : undefined
  if (assetCountries && assetCountries.length) {
    // A user without countries falls back to every country of their regions.
    const mine = user.countries.length
      ? user.countries
      : Array.from(targeting!.countryRegion).filter(([, r]) => user.regions.length === 0 || user.regions.some((ur) => ur.toUpperCase() === r)).map(([c]) => c)
    return assetCountries.some((c) => mine.includes(c))
  }

  const assetRegions = parseRegions(asset.region)
  if (!user.regions.length || !assetRegions.length || assetRegions.includes('GLOBAL')) return true
  return assetRegions.some((r) => user.regions.some((ur) => ur.toUpperCase() === r.toUpperCase()))
}

// Loads countries and audiences for every asset (a few thousand rows at most).
export async function loadTargeting(db: D1Database): Promise<Targeting> {
  const [countries, audience, geo] = await Promise.all([
    db.prepare('SELECT asset_id, country_code FROM asset_countries').all<any>().catch(() => ({ results: [] as any[] })),
    db.prepare('SELECT asset_id, user_id FROM asset_audience').all<any>().catch(() => ({ results: [] as any[] })),
    db.prepare('SELECT code, region_code FROM countries').all<any>().catch(() => ({ results: [] as any[] })),
  ])
  const byAsset = new Map<number, string[]>()
  for (const r of countries.results || []) {
    const list = byAsset.get(r.asset_id) || []
    list.push(r.country_code)
    byAsset.set(r.asset_id, list)
  }
  const aud = new Map<number, number[]>()
  for (const r of audience.results || []) {
    const list = aud.get(r.asset_id) || []
    list.push(Number(r.user_id))
    aud.set(r.asset_id, list)
  }
  return { countries: byAsset, audience: aud, countryRegion: new Map((geo.results || []).map((r: any) => [r.code, r.region_code])) }
}

// ---- "Ver como usuario": a signed cookie naming the viewed user and the
// admin/area manager doing it. Only honoured alongside the actor's own session.
export const VIEW_AS_COOKIE = 'bc_view_as'

export async function createViewAsToken(secret: string, targetId: number, actorId: number, ttlSeconds = 3600): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds
  const payload = `va.${targetId}.${actorId}.${exp}`
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret), encoder.encode(payload))
  return `${payload}.${toBase64Url(new Uint8Array(sig))}`
}

export async function verifyViewAsToken(secret: string, token: string | null): Promise<{ targetId: number; actorId: number } | null> {
  if (!token) return null
  const parts = token.split('.')
  if (parts.length !== 5 || parts[0] !== 'va') return null
  const [, t, a, exp, sig] = parts
  if (![t, a, exp].every((x) => /^\d+$/.test(x)) || Number(exp) < Math.floor(Date.now() / 1000)) return null
  let signature: Uint8Array
  try {
    signature = fromBase64Url(sig)
  } catch {
    return null
  }
  const ok = await crypto.subtle.verify('HMAC', await hmacKey(secret), signature, encoder.encode(`va.${t}.${a}.${exp}`))
  return ok ? { targetId: Number(t), actorId: Number(a) } : null
}

export function viewAsCookie(token: string | null): string {
  return token
    ? `${VIEW_AS_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600`
    : `${VIEW_AS_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`
}

// SHA-256 hex of an invitation token (only the hash is stored).
export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value))
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}
