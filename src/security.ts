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

// ---- Asset visibility (same rules as /api/public/assets) ----
export type SessionUser = {
  id: number
  email: string
  name: string
  role: 'admin' | 'marketing' | 'distributor' | 'agency'
  region: string | null
  country: string | null
  language: string | null
  brandsAccess: number[]
  regions: string[]
}

export function isStaff(user: SessionUser | null | undefined): boolean {
  return !!user && (user.role === 'admin' || user.role === 'marketing')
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

export function canSeeAsset(
  user: SessionUser,
  asset: { brand_id?: number | null; region?: string | null; status?: string | null },
  secondaryBrandIds: number[] = [],
): boolean {
  if (isStaff(user)) return true
  if (asset.status === 'draft') return false
  if (!user.brandsAccess.length) return false
  const brands = new Set<number>(secondaryBrandIds)
  if (asset.brand_id) brands.add(Number(asset.brand_id))
  if (!Array.from(brands).some((id) => user.brandsAccess.includes(id))) return false
  const assetRegions = parseRegions(asset.region)
  if (!user.regions.length || !assetRegions.length || assetRegions.includes('GLOBAL')) return true
  return assetRegions.some((r) => user.regions.some((ur) => ur.toUpperCase() === r.toUpperCase()))
}
