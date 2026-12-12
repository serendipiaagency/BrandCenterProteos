// "¿Qué hay dentro?" for ZIP materials: lists the files inside a ZIP without
// downloading it. Reads only the end of the file from R2 (the ZIP's central
// directory), so it costs a few KB even for a 1 GB archive.
//
//   GET /api/assets/:id/zip-contents -> { entries: [{ name, size, dir }], total, truncated }

import { canSeeAsset, isStaff, loadTargeting } from './security'

const MAX_ENTRIES = 2000
const TAIL = 66000 // EOCD (22 bytes) + max comment (65535)

type Entry = { name: string; size: number; dir: boolean }

async function readRange(bucket: R2Bucket, key: string, offset: number, length: number): Promise<Uint8Array | null> {
  const obj = await bucket.get(key, { range: { offset, length } })
  if (!obj) return null
  return new Uint8Array(await obj.arrayBuffer())
}

function u16(b: Uint8Array, o: number) {
  return b[o] | (b[o + 1] << 8)
}
function u32(b: Uint8Array, o: number) {
  return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16)) + b[o + 3] * 0x1000000
}
function u64(b: Uint8Array, o: number) {
  return u32(b, o) + u32(b, o + 4) * 0x100000000
}

export async function listZip(bucket: R2Bucket, key: string, size: number): Promise<{ entries: Entry[]; total: number; truncated: boolean } | null> {
  const tailLen = Math.min(TAIL, size)
  const tail = await readRange(bucket, key, size - tailLen, tailLen)
  if (!tail) return null
  // End of central directory record: PK\x05\x06, searched from the end.
  let eocd = -1
  for (let i = tail.length - 22; i >= 0; i--) {
    if (tail[i] === 0x50 && tail[i + 1] === 0x4b && tail[i + 2] === 0x05 && tail[i + 3] === 0x06) {
      eocd = i
      break
    }
  }
  if (eocd < 0) return null
  let total = u16(tail, eocd + 10)
  let cdSize = u32(tail, eocd + 12)
  let cdOffset = u32(tail, eocd + 16)
  // ZIP64: the real values live in the ZIP64 end record.
  if (cdOffset === 0xffffffff || cdSize === 0xffffffff || total === 0xffff) {
    const loc = eocd - 20
    if (loc >= 0 && u32(tail, loc) === 0x07064b50) {
      const z64Offset = u64(tail, loc + 8)
      const rec = await readRange(bucket, key, z64Offset, 56)
      if (!rec || u32(rec, 0) !== 0x06064b50) return null
      total = u64(rec, 32)
      cdSize = u64(rec, 40)
      cdOffset = u64(rec, 48)
    }
  }
  // Very large indexes: read only the first part.
  const readLen = Math.min(cdSize, 4 * 1024 * 1024)
  const cd = await readRange(bucket, key, cdOffset, readLen)
  if (!cd) return null
  const entries: Entry[] = []
  const decoderUtf8 = new TextDecoder('utf-8')
  const decoderLatin = new TextDecoder('latin1')
  let p = 0
  while (p + 46 <= cd.length && u32(cd, p) === 0x02014b50 && entries.length < MAX_ENTRIES) {
    const flags = u16(cd, p + 8)
    let usize = u32(cd, p + 24)
    const nameLen = u16(cd, p + 28)
    const extraLen = u16(cd, p + 30)
    const commentLen = u16(cd, p + 32)
    if (p + 46 + nameLen > cd.length) break
    const nameBytes = cd.subarray(p + 46, p + 46 + nameLen)
    const name = (flags & 0x800 ? decoderUtf8 : /[\x80-\xff]/.test(String.fromCharCode(...nameBytes)) ? decoderUtf8 : decoderLatin).decode(nameBytes)
    if (usize === 0xffffffff) {
      // ZIP64 extra field (id 0x0001) holds the real size first.
      let e = p + 46 + nameLen
      const end = e + extraLen
      while (e + 4 <= end && e + 4 <= cd.length) {
        const id = u16(cd, e)
        const len = u16(cd, e + 2)
        if (id === 0x0001 && len >= 8) {
          usize = u64(cd, e + 4)
          break
        }
        e += 4 + len
      }
    }
    // Skip macOS metadata that only confuses people.
    if (!name.startsWith('__MACOSX/') && !/(^|\/)\.DS_Store$/.test(name)) {
      entries.push({ name, size: usize, dir: name.endsWith('/') })
    }
    p += 46 + nameLen + extraLen + commentLen
  }
  return { entries, total, truncated: entries.length >= MAX_ENTRIES || readLen < cdSize }
}

export function registerV2Zip(app: any) {
  app.get('/api/assets/:id/zip-contents', async (c: any) => {
    const viewer = c.get('user')
    const id = Number(c.req.param('id'))
    const asset: any = await c.env.DB.prepare('SELECT id, filename, file_url, file_type, original_filename, brand_id, region, status, visibility FROM assets WHERE id = ?').bind(id).first()
    if (!asset) return c.json({ error: 'Not found' }, 404)
    if (!isStaff(viewer)) {
      const { results: extra } = await c.env.DB.prepare('SELECT brand_id FROM asset_brands WHERE asset_id = ?').bind(id).all()
      if (!canSeeAsset(viewer, asset, (extra || []).map((r: any) => Number(r.brand_id)), await loadTargeting(c.env.DB))) {
        return c.json({ error: 'Not allowed' }, 403)
      }
    }
    const key = String(asset.filename || String(asset.file_url || '').replace(/^\/api\/files\//, ''))
    let bucket: R2Bucket = c.env.R2
    let head = await bucket.head(key)
    if (!head && c.env.R2_PROD_READONLY) {
      bucket = c.env.R2_PROD_READONLY
      head = await bucket.head(key)
    }
    if (!head) return c.json({ error: 'File not found' }, 404)
    try {
      const list = await listZip(bucket, key, head.size)
      if (!list) return c.json({ error: 'No es un ZIP o no se puede leer su índice' }, 422)
      return c.json(list, { headers: { 'Cache-Control': 'private, max-age=3600' } })
    } catch (err) {
      console.error('zip-contents', id, err)
      return c.json({ error: 'No se pudo leer el ZIP' }, 500)
    }
  })
}
