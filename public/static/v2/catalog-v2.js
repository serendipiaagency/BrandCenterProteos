// ============================================
// Brand Center PBSerum v2 — Catalog, wired to the real backend.
// Same endpoints, same auth/token scheme as public/static/catalog.js
// (checkAuth/catalog_token, /api/public/*, trackDownload) — this file
// only replaces the front end, not the API or the access-control logic.
//
// On top of the filter panel: a personalised hero, sort + grid/list
// toolbar, shareable URL state, a quick-look drawer per material
// (preview, metadata, related materials, prev/next), a ⌘K/Ctrl+K
// command palette, view transitions, skeleton loading and toasts.
// ============================================

const NEW_WINDOW_DAYS = 14
const PAGE_SIZE = 12
const SORT_OPTIONS = [
  { id: 'recent', label: 'Más recientes' },
  { id: 'oldest', label: 'Más antiguos' },
  { id: 'az', label: 'Nombre (A–Z)' },
  { id: 'size', label: 'Tamaño (mayor primero)' },
]
const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '')
const prefersReducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)

// ---- Storage that never throws (private windows and sandboxed iframes can deny it) ----
const memoryStore = new Map()
function storageGet(key) {
  try {
    return localStorage.getItem(key) || sessionStorage.getItem(key)
  } catch {
    return memoryStore.has(key) ? memoryStore.get(key) : null
  }
}
function storageSet(key, value, { alsoSession = false } = {}) {
  try {
    localStorage.setItem(key, value)
    if (alsoSession) sessionStorage.setItem(key, value)
  } catch {
    memoryStore.set(key, value)
  }
}
function storageRemove(key) {
  try {
    localStorage.removeItem(key)
    sessionStorage.removeItem(key)
  } catch {
    memoryStore.delete(key)
  }
}
function readJson(key, fallback) {
  try {
    const raw = storageGet(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

// ---- Auth (identical mechanism to catalog.js) ----
const checkAuth = async () => {
  const token = storageGet('catalog_token')
  const redirectTarget = encodeURIComponent(window.location.pathname + window.location.search)
  const loginUrl = `/login?redirect=${redirectTarget}`

  if (!token) {
    window.location.href = loginUrl
    return false
  }

  try {
    const response = await axios.post('/api/public/verify-token', { token })
    if (!response.data.valid) {
      storageRemove('catalog_token')
      storageRemove('catalog_user')
      window.location.href = loginUrl
      return false
    }
    if (response.data.user) {
      storageSet('catalog_user', JSON.stringify(response.data.user), { alsoSession: true })
    }
    return true
  } catch (error) {
    window.location.href = loginUrl
    return false
  }
}

// ---- API (same endpoints/headers as catalog.js's `api` object) ----
const api = {
  getHeaders() {
    const token = storageGet('catalog_token')
    return {
      'Cache-Control': 'no-cache',
      'Pragma': 'no-cache',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
    }
  },
  async getBrands() {
    const response = await axios.get('/api/public/brands', { headers: this.getHeaders() })
    return response.data.brands || []
  },
  async getMaterialTypes() {
    const response = await axios.get('/api/public/material-types', { headers: this.getHeaders() })
    return response.data.materialTypes || []
  },
  // No filters on purpose: the server already scopes this to what the
  // signed-in user can see (brand/region access, draft visibility). The
  // full accessible set is fetched once; search/filter/sort/pagination run
  // client-side — the endpoint has no LIMIT today, same as catalog.js.
  async getAssets() {
    const response = await axios.get(`/api/public/assets?_t=${Date.now()}`, { headers: this.getHeaders() })
    return response.data.assets || []
  },
}

const trackDownload = async (assetId) => {
  try {
    const catalogUser = readJson('catalog_user', {})
    if (!catalogUser.id) return
    await axios.post('/api/analytics/track/download', { assetId: parseInt(assetId, 10), userId: parseInt(catalogUser.id, 10) })
  } catch (error) {
    console.error('❌ Failed to track download:', error)
  }
}

// ---- Small helpers ----
function normalizeFileType(fileType) {
  return (fileType || '').toLowerCase()
}
function fileTypeLabel(fileType) {
  const ft = normalizeFileType(fileType)
  if (!ft) return '—'
  if (ft.includes('pdf')) return 'PDF'
  if (ft.includes('zip') || ft.includes('rar') || ft.includes('7z')) return 'ZIP'
  return ft.replace(/^(image|video|application)\//, '').toUpperCase()
}
function isImageType(fileType) {
  const ft = normalizeFileType(fileType)
  return ft.includes('image') || /jpg|jpeg|png|webp|gif|svg/.test(ft)
}
function isVideoType(fileType) {
  const ft = normalizeFileType(fileType)
  return ft.includes('video') || /mp4|mov|avi|webm/.test(ft)
}
function isArchiveType(fileType) {
  const ft = normalizeFileType(fileType)
  return ft.includes('zip') || ft.includes('rar') || ft.includes('7z')
}
function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return ''
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let i = 0
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024
    i++
  }
  return `${value.toFixed(value < 10 && i > 0 ? 1 : 0)} ${units[i]}`
}
// D1 returns CURRENT_TIMESTAMP as "YYYY-MM-DD HH:MM:SS" (UTC, no "T"/"Z"),
// which Safari's Date.parse rejects — normalise before parsing.
function parseDate(value) {
  if (!value) return null
  const str = String(value)
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(str) ? `${str.replace(' ', 'T')}Z` : str
  const time = Date.parse(iso)
  return Number.isNaN(time) ? null : time
}
function formatDate(value) {
  const time = parseDate(value)
  if (time === null) return '—'
  return new Date(time).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
}
function isNewAsset(asset) {
  const time = parseDate(asset.created_at)
  return time !== null && Date.now() - time < NEW_WINDOW_DAYS * 86400000
}
function normalizeText(str) {
  return (str || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
}
function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
// Accent-insensitive highlight: precomposed Spanish characters normalise
// 1:1, so the match index in the normalised string lines up with the original.
function highlight(text, rawQuery) {
  const query = normalizeText(rawQuery)
  if (!query) return escapeHtml(text)
  const index = normalizeText(text).indexOf(query)
  if (index === -1) return escapeHtml(text)
  return `${escapeHtml(text.slice(0, index))}<mark>${escapeHtml(text.slice(index, index + query.length))}</mark>${escapeHtml(text.slice(index + query.length))}`
}
function assetTitle(asset) {
  return asset.title || asset.original_filename || `Material ${asset.id}`
}
function withTransition(update) {
  if (document.startViewTransition && !prefersReducedMotion) {
    document.startViewTransition(update)
  } else {
    update()
  }
}

// ---- Icons (added to the page's existing inline sprite, so the server
// template and the demo page don't need to list them) ----
const EXTRA_ICONS = {
  'icon-grid': '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  'icon-list': '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
  'icon-link': '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  'icon-arrow-up': '<line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/>',
  'icon-chevron-right': '<polyline points="9 18 15 12 9 6"/>',
  'icon-external': '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
  'icon-sparkles': '<path d="M12 3l1.9 4.6 4.6 1.9-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z"/>',
  'icon-eye': '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
}
function ensureIcons() {
  const defs = document.querySelector('svg defs')
  if (!defs) return
  Object.entries(EXTRA_ICONS).forEach(([id, body]) => {
    if (document.getElementById(id)) return
    const symbol = document.createElementNS('http://www.w3.org/2000/svg', 'symbol')
    symbol.setAttribute('id', id)
    symbol.setAttribute('viewBox', '0 0 24 24')
    symbol.innerHTML = body
    defs.appendChild(symbol)
  })
}
const icon = (id, extraClass = '') => `<svg class="vc-icon ${extraClass}" aria-hidden="true"><use href="#${id}"></use></svg>`

// ---- State ----
const state = {
  loaded: false,
  brands: [],
  brandsById: new Map(),
  materialTypes: [],
  materialTypesById: new Map(),
  fileTypeFacets: [], // [{ id: 'pdf', label: 'PDF', count }]
  allAssets: [],
  assetsById: new Map(),
  filtered: [],
  visibleCount: 0,
  searchQuery: '',
  sort: 'recent',
  view: storageGet('v2_view') === 'list' ? 'list' : 'grid',
  selectedBrandIds: new Set(),
  selectedMaterialTypeIds: new Set(),
  selectedFileTypes: new Set(),
  favoritesOnly: false,
  newOnly: false,
  openAssetId: null,
  // Favorites are NOT a backend feature today (no favorites table/endpoint)
  // — stored per browser only until the real feature is built.
  favorites: new Set(readJson('v2_favorites', [])),
}

// ============================================
// Shell: hero, toolbar, overlays — injected once so the server template
// (src/v2-catalog-template.tsx) and the demo page share one implementation.
// ============================================
function enhanceShell() {
  ensureIcons()

  const favButton = document.getElementById('favorites-toggle')
  if (favButton && !document.getElementById('palette-trigger')) {
    favButton.style.marginLeft = '0'
    favButton.setAttribute('aria-pressed', 'false')
    favButton.setAttribute('aria-label', 'Mis favoritos')
    // Wrap the bare text node so the label can collapse to icon-only on phones.
    Array.from(favButton.childNodes)
      .filter((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim())
      .forEach((node) => {
        const span = document.createElement('span')
        span.className = 'vc-header-fav__label'
        span.textContent = node.textContent.trim()
        node.replaceWith(span)
      })
    favButton.insertAdjacentHTML('beforebegin', `
      <button type="button" class="vc-header-search" id="palette-trigger" onclick="openPalette()" aria-label="Búsqueda rápida">
        ${icon('icon-search')}
        <span class="vc-header-search__label">Busca cualquier material…</span>
        <span class="vc-header-search__keys"><kbd>${IS_MAC ? '⌘' : 'Ctrl'}</kbd><kbd>K</kbd></span>
      </button>
    `)
  }

  const title = document.querySelector('.vc-section-title')
  if (title) {
    title.outerHTML = `
      <section class="vc-hero" id="hero" aria-label="Resumen">
        <div class="vc-hero__intro">
          <div class="vc-skeleton" style="height:14px;width:140px;margin-bottom:12px;"></div>
          <div class="vc-skeleton" style="height:30px;width:220px;margin-bottom:12px;"></div>
          <div class="vc-skeleton" style="height:14px;width:min(420px,100%);"></div>
        </div>
      </section>
      <div class="vc-toolbar" id="toolbar"></div>
    `
  }

  document.body.insertAdjacentHTML('beforeend', `
    <div class="vc-drawer" id="quicklook" hidden>
      <div class="vc-drawer__backdrop" onclick="closeQuickLook()"></div>
      <aside class="vc-drawer__panel" role="dialog" aria-modal="true" aria-labelledby="ql-title">
        <header class="vc-drawer__header">
          <div class="vc-drawer__nav" id="ql-nav">
            <button type="button" class="vc-icon-btn" onclick="stepQuickLook(-1)" title="Anterior (←)" aria-label="Material anterior">${icon('icon-chevron-left')}</button>
            <span id="ql-position"></span>
            <button type="button" class="vc-icon-btn" onclick="stepQuickLook(1)" title="Siguiente (→)" aria-label="Material siguiente">${icon('icon-chevron-right')}</button>
          </div>
          <button type="button" class="vc-icon-btn" id="ql-close" onclick="closeQuickLook()" title="Cerrar (Esc)" aria-label="Cerrar vista rápida">${icon('icon-close')}</button>
        </header>
        <div class="vc-drawer__body" id="ql-body"></div>
      </aside>
    </div>

    <div class="vc-palette" id="palette" hidden>
      <div class="vc-palette__backdrop" onclick="closePalette()"></div>
      <div class="vc-palette__dialog" role="dialog" aria-modal="true" aria-label="Búsqueda rápida">
        <div class="vc-palette__input-wrap">
          ${icon('icon-search')}
          <input type="text" id="palette-input" placeholder="Busca materiales, líneas, categorías o formatos…" autocomplete="off"
                 role="combobox" aria-expanded="true" aria-controls="palette-results"
                 oninput="renderPaletteResults()" onkeydown="onPaletteKeydown(event)" />
          <kbd>Esc</kbd>
        </div>
        <div class="vc-palette__results" id="palette-results" role="listbox"></div>
        <footer class="vc-palette__footer">
          <span><kbd>↑</kbd><kbd>↓</kbd> navegar</span>
          <span><kbd>↵</kbd> abrir</span>
          <span><kbd>Esc</kbd> cerrar</span>
        </footer>
      </div>
    </div>

    <div class="vc-toast" id="toast" role="status" aria-live="polite"></div>
    <button type="button" class="vc-back-to-top" id="back-to-top" onclick="window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' })" aria-label="Volver arriba">${icon('icon-arrow-up')}</button>
  `)

  applyViewClass()
  renderSkeletonGrid()

  // On tablets/phones the panel sits above the results; start it closed so
  // the materials are the first thing on screen.
  if (window.matchMedia('(max-width: 1024px)').matches) {
    const panel = document.getElementById('filters-panel')
    panel.classList.add('is-collapsed')
    panel.querySelector('.vc-filters__toggle').setAttribute('aria-expanded', 'false')
  }

  window.addEventListener('scroll', () => {
    document.getElementById('back-to-top').classList.toggle('is-visible', window.scrollY > 900)
  }, { passive: true })
  document.addEventListener('keydown', onGlobalKeydown)
}

function renderSkeletonGrid() {
  const grid = document.getElementById('asset-grid')
  grid.innerHTML = Array.from({ length: 8 }).map(() => `
    <article class="vc-card vc-card--skeleton" aria-hidden="true">
      <div class="vc-skeleton vc-skeleton--card"></div>
      <div class="vc-card__body">
        <div class="vc-skeleton" style="height:14px;width:85%;"></div>
        <div class="vc-skeleton" style="height:14px;width:55%;"></div>
        <div style="display:flex;gap:6px;margin-top:6px;">
          <div class="vc-skeleton" style="height:20px;width:64px;border-radius:999px;"></div>
          <div class="vc-skeleton" style="height:20px;width:90px;border-radius:999px;"></div>
        </div>
      </div>
    </article>
  `).join('')
}

function renderLoadError() {
  document.getElementById('asset-grid').innerHTML = `
    <div class="vc-empty" style="grid-column: 1 / -1;">
      <div class="vc-empty__icon">${icon('icon-file')}</div>
      <p>No se pudo cargar el catálogo. Comprueba tu conexión e inténtalo de nuevo.</p>
      <button class="vc-btn vc-btn--primary" onclick="window.location.reload()" style="margin-top: var(--space-3);">Reintentar</button>
    </div>
  `
}

// ============================================
// Data loading
// ============================================
async function loadInitialData() {
  enhanceShell()

  const ok = await checkAuth()
  if (!ok) return

  let brands, materialTypes, assets
  try {
    ;[brands, materialTypes, assets] = await Promise.all([api.getBrands(), api.getMaterialTypes(), api.getAssets()])
  } catch (error) {
    console.error('❌ Failed to load catalog data:', error)
    renderLoadError()
    return
  }

  state.brands = brands
  state.materialTypes = materialTypes
  state.allAssets = assets
  brands.forEach((b) => state.brandsById.set(b.id, b))
  materialTypes.forEach((mt) => state.materialTypesById.set(mt.id, mt))
  assets.forEach((a) => state.assetsById.set(a.id, a))

  // There's no lookup table for file types — it's a free-text column on
  // assets (migrations/0001_initial_schema.sql) — so the facet is built
  // from what's actually present in the accessible list.
  const counts = new Map()
  assets.forEach((a) => {
    const key = normalizeFileType(a.file_type) || 'otro'
    counts.set(key, (counts.get(key) || 0) + 1)
  })
  state.fileTypeFacets = Array.from(counts.entries())
    .map(([key, count]) => ({ id: key, label: fileTypeLabel(key), count }))
    .sort((a, b) => b.count - a.count)

  // Deep links from /brand-v2/:name and /category-v2/:name.
  if (window.BRAND_FILTER) {
    const match = brands.find((b) => b.name === window.BRAND_FILTER || b.display_name === window.BRAND_FILTER)
    if (match) state.selectedBrandIds.add(match.id)
  }
  if (window.CATEGORY_FILTER) {
    const match = materialTypes.find((mt) => mt.name === window.CATEGORY_FILTER || mt.display_name === window.CATEGORY_FILTER)
    if (match) state.selectedMaterialTypeIds.add(match.id)
  }
  const pendingAssetId = readUrlState()

  state.loaded = true
  renderHero()
  renderToolbar()
  renderFilterPanel()
  document.getElementById('search-input').value = state.searchQuery
  filterOptionsBySearch()
  applyFilters()

  if (pendingAssetId && state.assetsById.has(pendingAssetId)) openQuickLook(pendingAssetId)
}

// ============================================
// Shareable URL state — ?q=&linea=&cat=&tipo=&orden=&fav=&nuevos=&asset=
// (checkAuth preserves pathname+search through /login, so a shared view
// survives the login round-trip too)
// ============================================
function readUrlState() {
  const params = new URLSearchParams(window.location.search)
  const list = (key) => (params.get(key) || '').split(',').map((v) => v.trim()).filter(Boolean)

  list('linea').map(Number).filter((id) => state.brandsById.has(id)).forEach((id) => state.selectedBrandIds.add(id))
  list('cat').map(Number).filter((id) => state.materialTypesById.has(id)).forEach((id) => state.selectedMaterialTypeIds.add(id))
  list('tipo').filter((id) => state.fileTypeFacets.some((f) => f.id === id)).forEach((id) => state.selectedFileTypes.add(id))
  if (params.get('q')) state.searchQuery = params.get('q').slice(0, 200)
  if (SORT_OPTIONS.some((o) => o.id === params.get('orden'))) state.sort = params.get('orden')
  if (params.get('fav') === '1') state.favoritesOnly = true
  if (params.get('nuevos') === '1') state.newOnly = true
  const assetId = Number(params.get('asset'))
  return Number.isInteger(assetId) && assetId > 0 ? assetId : null
}

function currentViewParams({ includeAsset = true } = {}) {
  const params = new URLSearchParams()
  if (state.searchQuery) params.set('q', state.searchQuery)
  if (state.selectedBrandIds.size) params.set('linea', Array.from(state.selectedBrandIds).join(','))
  if (state.selectedMaterialTypeIds.size) params.set('cat', Array.from(state.selectedMaterialTypeIds).join(','))
  if (state.selectedFileTypes.size) params.set('tipo', Array.from(state.selectedFileTypes).join(','))
  if (state.sort !== 'recent') params.set('orden', state.sort)
  if (state.favoritesOnly) params.set('fav', '1')
  if (state.newOnly) params.set('nuevos', '1')
  if (includeAsset && state.openAssetId) params.set('asset', String(state.openAssetId))
  return params
}

function writeUrlState() {
  if (!state.loaded) return
  const qs = currentViewParams().toString()
  try {
    history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : ''))
  } catch {
    // Sandboxed frames can refuse history changes — the view still works.
  }
}

// ============================================
// Hero + toolbar
// ============================================
function renderHero() {
  const hero = document.getElementById('hero')
  if (!hero) return
  const user = readJson('catalog_user', {})
  const firstName = String(user.name || '').trim().split(/\s+/)[0]
  const newCount = state.allAssets.filter(isNewAsset).length
  const lineCount = state.brands.length

  hero.innerHTML = `
    <div class="vc-hero__intro">
      <p class="vc-hero__eyebrow">Brand Center PBSerum</p>
      <h1 class="vc-hero__title">${firstName ? `Hola, ${escapeHtml(firstName)}` : 'Hola'}</h1>
      <p class="vc-hero__subtitle">
        Tienes acceso a <strong>${state.allAssets.length} materiales</strong>
        de <strong>${lineCount} ${lineCount === 1 ? 'línea' : 'líneas'} de producto</strong>.
        Ábrelos en vista rápida, guárdalos en favoritos o comparte una vista filtrada con un enlace.
      </p>
    </div>
    <div class="vc-hero__stats">
      <button type="button" class="vc-stat" id="stat-new" onclick="toggleNewOnly()" aria-pressed="false">
        <span class="vc-stat__icon">${icon('icon-sparkles')}</span>
        <span class="vc-stat__value">${newCount}</span>
        <span class="vc-stat__label">nuevos en ${NEW_WINDOW_DAYS} días</span>
      </button>
      <button type="button" class="vc-stat" id="stat-fav" onclick="toggleFavoritesOnly()" aria-pressed="false">
        <span class="vc-stat__icon">${icon('icon-heart')}</span>
        <span class="vc-stat__value" id="stat-fav-value">0</span>
        <span class="vc-stat__label">en favoritos</span>
      </button>
      <button type="button" class="vc-stat vc-stat--quiet" onclick="openPalette()">
        <span class="vc-stat__icon">${icon('icon-search')}</span>
        <span class="vc-stat__value vc-stat__value--keys"><kbd>${IS_MAC ? '⌘' : 'Ctrl'}</kbd><kbd>K</kbd></span>
        <span class="vc-stat__label">búsqueda rápida</span>
      </button>
    </div>
  `
  updateHeroStats()
}

function favoriteCount() {
  let count = 0
  state.favorites.forEach((id) => { if (state.assetsById.has(id)) count++ })
  return count
}

function updateHeroStats() {
  const favValue = document.getElementById('stat-fav-value')
  if (favValue) favValue.textContent = String(favoriteCount())
  document.getElementById('stat-new')?.setAttribute('aria-pressed', String(state.newOnly))
  document.getElementById('stat-fav')?.setAttribute('aria-pressed', String(state.favoritesOnly))
  const favButton = document.getElementById('favorites-toggle')
  if (favButton) {
    favButton.setAttribute('aria-pressed', String(state.favoritesOnly))
    favButton.style.background = state.favoritesOnly ? 'var(--accent-500)' : 'rgba(255,255,255,.14)'
  }
}

function renderToolbar() {
  const toolbar = document.getElementById('toolbar')
  if (!toolbar) return
  toolbar.innerHTML = `
    <p class="vc-toolbar__summary" id="toolbar-summary" aria-live="polite"></p>
    <div class="vc-toolbar__actions">
      <label class="vc-select">
        <span>Ordenar</span>
        <select id="sort-select" onchange="setSort(this.value)">
          ${SORT_OPTIONS.map((o) => `<option value="${o.id}">${o.label}</option>`).join('')}
        </select>
      </label>
      <div class="vc-segmented" role="group" aria-label="Tipo de vista">
        <button type="button" data-view="grid" onclick="setView('grid')" title="Cuadrícula" aria-label="Vista en cuadrícula">${icon('icon-grid')}</button>
        <button type="button" data-view="list" onclick="setView('list')" title="Lista" aria-label="Vista en lista">${icon('icon-list')}</button>
      </div>
      <button type="button" class="vc-btn vc-btn--ghost vc-btn--sm" onclick="copyViewLink()" title="Copia un enlace con estos filtros">
        ${icon('icon-link')} <span>Compartir vista</span>
      </button>
    </div>
  `
  document.getElementById('sort-select').value = state.sort
  updateViewButtons()
}

function renderToolbarSummary() {
  const summary = document.getElementById('toolbar-summary')
  if (!summary) return
  const total = state.filtered.length
  if (total === 0) {
    summary.innerHTML = 'Ningún material coincide'
    return
  }
  const shown = Math.min(state.visibleCount, total)
  summary.innerHTML = shown < total
    ? `Mostrando <strong>${shown}</strong> de <strong>${total}</strong> materiales`
    : `<strong>${total}</strong> ${total === 1 ? 'material' : 'materiales'}`
}

function setSort(sortId) {
  if (!SORT_OPTIONS.some((o) => o.id === sortId)) return
  state.sort = sortId
  applyFilters({ animate: true })
}

function setView(view) {
  state.view = view === 'list' ? 'list' : 'grid'
  storageSet('v2_view', state.view)
  withTransition(() => {
    applyViewClass()
    updateViewButtons()
  })
}

function applyViewClass() {
  document.getElementById('asset-grid').classList.toggle('vc-grid--list', state.view === 'list')
}

function updateViewButtons() {
  document.querySelectorAll('.vc-segmented [data-view]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.view === state.view))
  })
}

// ============================================
// Filter panel (built once from real data; only classes/badges change afterwards)
// ============================================
function renderFilterPanel() {
  renderGroup('options-linea', state.brands.map((b) => ({ id: b.id, label: b.display_name, count: countAssets((a) => assetBrandIds(a).has(b.id)) })), state.selectedBrandIds, 'brand')
  renderGroup('options-categoria', state.materialTypes.map((mt) => ({ id: mt.id, label: mt.display_name, count: countAssets((a) => a.material_type_id === mt.id) })), state.selectedMaterialTypeIds, 'mt')
  renderGroup('options-tipo', state.fileTypeFacets, state.selectedFileTypes, 'ft')
  expandGroupsWithSelection()
}

function expandGroupsWithSelection() {
  ;[['group-linea', state.selectedBrandIds], ['group-categoria', state.selectedMaterialTypeIds], ['group-tipo', state.selectedFileTypes]].forEach(([groupId, set]) => {
    if (set.size > 0) setGroupExpanded(groupId, true)
  })
}

function setGroupExpanded(groupId, expanded) {
  const group = document.getElementById(groupId)
  if (!group) return
  group.classList.toggle('is-collapsed', !expanded)
  group.querySelector('.vc-filter-group__label').setAttribute('aria-expanded', String(expanded))
}

function countAssets(predicate) {
  return state.allAssets.filter(predicate).length
}

function assetBrandIds(asset) {
  const ids = new Set()
  if (asset.brand_id) ids.add(asset.brand_id)
  if (Array.isArray(asset.brand_ids)) asset.brand_ids.forEach((id) => ids.add(id))
  return ids
}

function renderGroup(optionsContainerId, options, selectedSet, kind) {
  const container = document.getElementById(optionsContainerId)
  if (options.length === 0) {
    container.innerHTML = '<p style="font-size: var(--font-size-xs); color: var(--color-text-muted); padding: var(--space-1) var(--space-2);">No hay materiales accesibles en este grupo.</p>'
    return
  }
  container.innerHTML = options.map((opt) => {
    const checked = selectedSet.has(kind === 'ft' ? opt.id : Number(opt.id))
    return `
      <label class="vc-filter-option">
        <input type="checkbox" id="cb-${kind}-${escapeHtml(String(opt.id))}" data-kind="${kind}" data-id="${escapeHtml(String(opt.id))}" ${checked ? 'checked' : ''} onchange="toggleFilterValue(this)" />
        ${escapeHtml(opt.label)} <span class="vc-filter-option__count">${opt.count}</span>
      </label>
    `
  }).join('')
}

function selectedSetFor(kind) {
  if (kind === 'brand') return state.selectedBrandIds
  if (kind === 'mt') return state.selectedMaterialTypeIds
  return state.selectedFileTypes
}

function parseFilterId(kind, rawId) {
  return kind === 'ft' ? String(rawId) : Number(rawId)
}

function syncCheckboxes() {
  document.querySelectorAll('.vc-filter-group input[type="checkbox"]').forEach((cb) => {
    cb.checked = selectedSetFor(cb.dataset.kind).has(parseFilterId(cb.dataset.kind, cb.dataset.id))
  })
}

function toggleFilterValue(checkbox) {
  const set = selectedSetFor(checkbox.dataset.kind)
  const id = parseFilterId(checkbox.dataset.kind, checkbox.dataset.id)
  if (checkbox.checked) set.add(id)
  else set.delete(id)
  applyFilters({ animate: true })
}

function removeActiveFilter(kind, rawId) {
  selectedSetFor(kind).delete(parseFilterId(kind, rawId))
  syncCheckboxes()
  applyFilters({ animate: true })
}

// "Show me only this": used by the quick look's line/category chips and
// by the command palette.
function setOnlyFilter(kind, rawId) {
  const set = selectedSetFor(kind)
  set.clear()
  set.add(parseFilterId(kind, rawId))
  syncCheckboxes()
  setGroupExpanded({ brand: 'group-linea', mt: 'group-categoria', ft: 'group-tipo' }[kind], true)
  applyFilters({ animate: true })
}

function clearFilters() {
  state.selectedBrandIds.clear()
  state.selectedMaterialTypeIds.clear()
  state.selectedFileTypes.clear()
  state.favoritesOnly = false
  state.newOnly = false
  state.searchQuery = ''
  document.getElementById('search-input').value = ''
  syncCheckboxes()
  filterOptionsBySearch()
  updateHeroStats()
  applyFilters({ animate: true })
}

function toggleFavoritesOnly(force) {
  state.favoritesOnly = typeof force === 'boolean' ? force : !state.favoritesOnly
  updateHeroStats()
  applyFilters({ animate: true })
}

function toggleNewOnly(force) {
  state.newOnly = typeof force === 'boolean' ? force : !state.newOnly
  if (state.newOnly) {
    state.sort = 'recent'
    const select = document.getElementById('sort-select')
    if (select) select.value = 'recent'
  }
  updateHeroStats()
  applyFilters({ animate: true })
}

function toggleFavorite(assetId) {
  const isFav = state.favorites.has(assetId)
  if (isFav) state.favorites.delete(assetId)
  else state.favorites.add(assetId)
  storageSet('v2_favorites', JSON.stringify(Array.from(state.favorites)))

  document.querySelectorAll(`[data-fav-for="${assetId}"]`).forEach((btn) => {
    btn.setAttribute('aria-pressed', String(!isFav))
    btn.querySelector('svg').classList.toggle('vc-icon--fill', !isFav)
  })
  updateHeroStats()
  showToast(isFav ? 'Quitado de favoritos' : 'Guardado en favoritos')
  if (state.favoritesOnly && isFav) applyFilters({ animate: true })
}

// ---- Search in the panel: filters the grid AND surfaces matching filter options ----
let searchDebounce = null
function onSearchInput() {
  state.searchQuery = document.getElementById('search-input').value.trim()
  filterOptionsBySearch()
  clearTimeout(searchDebounce)
  searchDebounce = setTimeout(() => applyFilters(), 120)
}

function filterOptionsBySearch() {
  const query = normalizeText(state.searchQuery)
  document.querySelectorAll('.vc-filter-group').forEach((group) => {
    let anyMatch = false
    group.querySelectorAll('.vc-filter-option').forEach((option) => {
      const match = !query || normalizeText(option.textContent).includes(query)
      option.classList.toggle('is-hidden', !match)
      if (match) anyMatch = true
    })
    group.classList.toggle('has-no-match', query.length > 0 && !anyMatch)
    if (query && anyMatch) setGroupExpanded(group.id, true)
  })
}

// ============================================
// Core filtering + sorting (real data, client-side)
// ============================================
function computeFiltered() {
  const query = normalizeText(state.searchQuery)
  const filtered = state.allAssets.filter((asset) => {
    if (state.selectedBrandIds.size > 0) {
      const ids = assetBrandIds(asset)
      if (!Array.from(state.selectedBrandIds).some((id) => ids.has(id))) return false
    }
    if (state.selectedMaterialTypeIds.size > 0 && !state.selectedMaterialTypeIds.has(asset.material_type_id)) return false
    if (state.selectedFileTypes.size > 0 && !state.selectedFileTypes.has(normalizeFileType(asset.file_type) || 'otro')) return false
    if (state.favoritesOnly && !state.favorites.has(asset.id)) return false
    if (state.newOnly && !isNewAsset(asset)) return false
    if (query) {
      const haystack = normalizeText(`${asset.title || ''} ${asset.original_filename || ''} ${asset.description || ''}`)
      if (!haystack.includes(query)) return false
    }
    return true
  })

  const time = (a) => parseDate(a.created_at) || 0
  const sorters = {
    recent: (a, b) => time(b) - time(a),
    oldest: (a, b) => time(a) - time(b),
    az: (a, b) => assetTitle(a).localeCompare(assetTitle(b), 'es', { sensitivity: 'base' }),
    size: (a, b) => (b.file_size || 0) - (a.file_size || 0),
  }
  state.filtered = filtered.sort(sorters[state.sort] || sorters.recent)
}

function applyFilters({ animate = false } = {}) {
  const update = () => {
    computeFiltered()
    state.visibleCount = Math.min(PAGE_SIZE, state.filtered.length)
    updateGroupBadges()
    renderActiveChips()
    renderResultCount()
    renderGrid()
    renderToolbarSummary()
    updateSentinel()
  }
  if (animate) withTransition(update)
  else update()
  writeUrlState()
}

function updateGroupBadges() {
  document.getElementById('badge-linea').textContent = state.selectedBrandIds.size || ''
  document.getElementById('badge-categoria').textContent = state.selectedMaterialTypeIds.size || ''
  document.getElementById('badge-tipo').textContent = state.selectedFileTypes.size || ''
  const total = state.selectedBrandIds.size + state.selectedMaterialTypeIds.size + state.selectedFileTypes.size
  const toggleLabel = document.querySelector('.vc-filters__toggle-label')
  if (toggleLabel) toggleLabel.textContent = total ? `Mostrar filtros (${total})` : 'Mostrar filtros'
}

function renderResultCount() {
  document.getElementById('result-count').textContent = `${state.filtered.length} resultado${state.filtered.length === 1 ? '' : 's'}`
}

function activeFilterEntries() {
  const entries = []
  state.selectedBrandIds.forEach((id) => entries.push({ kind: 'brand', id, label: state.brandsById.get(id)?.display_name || String(id) }))
  state.selectedMaterialTypeIds.forEach((id) => entries.push({ kind: 'mt', id, label: state.materialTypesById.get(id)?.display_name || String(id) }))
  state.selectedFileTypes.forEach((id) => {
    const facet = state.fileTypeFacets.find((f) => f.id === id)
    entries.push({ kind: 'ft', id, label: facet ? facet.label : fileTypeLabel(id) })
  })
  return entries
}

function renderActiveChips() {
  const container = document.getElementById('active-filters')
  const entries = activeFilterEntries()
  const extras = []
  if (state.searchQuery) extras.push({ label: `“${state.searchQuery}”`, onclick: "document.getElementById('search-input').value='';onSearchInput()" })
  if (state.newOnly) extras.push({ label: 'Solo novedades', onclick: 'toggleNewOnly(false)' })
  if (state.favoritesOnly) extras.push({ label: 'Solo favoritos', onclick: 'toggleFavoritesOnly(false)' })

  if (!entries.length && !extras.length) {
    container.style.display = 'none'
    container.innerHTML = ''
    return
  }
  container.style.display = 'flex'
  const close = icon('icon-close')
  const chips = entries.map((e) => `
    <button type="button" class="vc-active-chip" onclick="removeActiveFilter('${e.kind}', '${escapeHtml(String(e.id))}')" title="Quitar filtro">
      ${escapeHtml(e.label)} ${close}
    </button>
  `).concat(extras.map((x) => `
    <button type="button" class="vc-active-chip vc-active-chip--accent" onclick="${x.onclick}" title="Quitar filtro">
      ${escapeHtml(x.label)} ${close}
    </button>
  `))
  chips.push('<button type="button" class="vc-active-chip vc-active-chip--clear" onclick="clearFilters()">Limpiar todo</button>')
  container.innerHTML = chips.join('')
}

// ============================================
// Grid + infinite scroll
// ============================================
function renderGrid() {
  const grid = document.getElementById('asset-grid')
  if (state.filtered.length === 0) {
    const hasFilters = activeFilterEntries().length || state.searchQuery || state.newOnly || state.favoritesOnly
    grid.innerHTML = `
      <div class="vc-empty" style="grid-column: 1 / -1;">
        <div class="vc-empty__icon">${icon(state.favoritesOnly ? 'icon-heart' : 'icon-search')}</div>
        <p>${state.favoritesOnly && state.favorites.size === 0
          ? 'Aún no tienes favoritos. Pulsa el corazón de cualquier material para guardarlo aquí.'
          : 'No se encontraron materiales con estos filtros.'}</p>
        ${hasFilters ? '<button class="vc-btn vc-btn--ghost" onclick="clearFilters()" style="margin-top: var(--space-3);">Limpiar filtros</button>' : ''}
      </div>
    `
    return
  }
  grid.innerHTML = state.filtered.slice(0, state.visibleCount).map(renderCard).join('')
}

function appendCards(from, to) {
  document.getElementById('asset-grid').insertAdjacentHTML('beforeend', state.filtered.slice(from, to).map(renderCard).join(''))
}

function previewSourceFor(asset) {
  return asset.thumbnail_url || (isImageType(asset.file_type) ? asset.file_url : null)
}

function renderCard(asset) {
  const brand = state.brandsById.get(asset.brand_id)
  const materialType = state.materialTypesById.get(asset.material_type_id)
  const previewSrc = previewSourceFor(asset)
  const isFav = state.favorites.has(asset.id)
  const title = assetTitle(asset)

  return `
    <article class="vc-card" style="view-transition-name: asset-${asset.id};">
      <button type="button" class="vc-card__preview" onclick="openQuickLook(${asset.id})" aria-label="Vista rápida: ${escapeHtml(title)}" style="${previewSrc ? '' : 'background:var(--brand-50);'}">
        ${previewSrc
          ? `<img src="${escapeHtml(previewSrc)}" alt="" loading="lazy" />`
          : `<svg class="vc-icon" style="width:2.5rem;height:2.5rem;color:var(--brand-300);" aria-hidden="true"><use href="#${isArchiveType(asset.file_type) ? 'icon-archive' : 'icon-file'}"></use></svg>`}
        <span class="vc-card__badges">
          <span class="vc-card__filetype">${escapeHtml(fileTypeLabel(asset.file_type))}</span>
          ${isNewAsset(asset) ? `<span class="vc-card__new">${icon('icon-sparkles')} Nuevo</span>` : ''}
        </span>
        <span class="vc-card__hint">${icon('icon-eye')} Vista rápida</span>
      </button>
      <button type="button" class="vc-card__favorite" data-fav-for="${asset.id}" aria-pressed="${isFav}" onclick="toggleFavorite(${asset.id})" title="Favorito" aria-label="Favorito">
        <svg class="vc-icon ${isFav ? 'vc-icon--fill' : ''}" aria-hidden="true"><use href="#icon-heart"></use></svg>
      </button>
      <div class="vc-card__body">
        <h3 class="vc-card__title"><button type="button" class="vc-card__title-btn" onclick="openQuickLook(${asset.id})">${escapeHtml(title)}</button></h3>
        <div class="vc-card__meta">
          ${brand ? `<span class="vc-chip">${escapeHtml(brand.display_name)}</span>` : ''}
          ${materialType ? `<span class="vc-chip">${escapeHtml(materialType.display_name)}</span>` : ''}
        </div>
        <div class="vc-card__footer">
          <span class="vc-card__size">${formatFileSize(asset.file_size)}</span>
          <a class="vc-btn vc-btn--icon vc-btn--ghost" href="${escapeHtml(asset.file_url)}" download title="Descargar" aria-label="Descargar ${escapeHtml(title)}" onclick="trackDownload(${asset.id})">
            ${icon('icon-download')}
          </a>
        </div>
      </div>
    </article>
  `
}

let isLoadingMore = false
function updateSentinel() {
  const sentinel = document.getElementById('scroll-sentinel')
  if (state.filtered.length === 0) {
    sentinel.style.display = 'none'
  } else if (state.visibleCount >= state.filtered.length) {
    sentinel.style.display = state.filtered.length > PAGE_SIZE ? 'flex' : 'none'
    sentinel.classList.add('vc-scroll-sentinel--end')
    sentinel.innerHTML = 'Has llegado al final — no hay más materiales que coincidan con estos filtros.'
  } else {
    sentinel.style.display = 'flex'
    sentinel.classList.remove('vc-scroll-sentinel--end')
    sentinel.innerHTML = '<div class="vc-spinner"></div> Cargando más materiales…'
  }
}

const scrollObserver = new IntersectionObserver((entries) => {
  if (!entries[0].isIntersecting || isLoadingMore || !state.loaded) return
  if (state.visibleCount >= state.filtered.length) return
  isLoadingMore = true
  const from = state.visibleCount
  state.visibleCount = Math.min(state.visibleCount + PAGE_SIZE, state.filtered.length)
  appendCards(from, state.visibleCount)
  renderToolbarSummary()
  updateSentinel()
  isLoadingMore = false
}, { rootMargin: '400px' })

// ============================================
// Quick look drawer — preview, metadata, related, prev/next, deep link
// ============================================
let lastFocusBeforeOverlay = null
let quickLookCloseTimer = null

function openQuickLook(assetId) {
  const asset = state.assetsById.get(assetId)
  if (!asset) return
  const drawer = document.getElementById('quicklook')
  const alreadyOpen = !drawer.hidden && drawer.classList.contains('is-open')
  state.openAssetId = assetId
  clearTimeout(quickLookCloseTimer)

  if (alreadyOpen) {
    withTransition(() => renderQuickLook(asset))
  } else {
    lastFocusBeforeOverlay = document.activeElement
    renderQuickLook(asset)
    drawer.hidden = false
    document.body.classList.add('vc-no-scroll')
    requestAnimationFrame(() => requestAnimationFrame(() => drawer.classList.add('is-open')))
    document.getElementById('ql-close').focus({ preventScroll: true })
  }
  writeUrlState()
}

function closeQuickLook() {
  const drawer = document.getElementById('quicklook')
  if (drawer.hidden) return
  drawer.classList.remove('is-open')
  state.openAssetId = null
  document.body.classList.remove('vc-no-scroll')
  writeUrlState()
  quickLookCloseTimer = setTimeout(() => {
    drawer.hidden = true
    document.getElementById('ql-body').innerHTML = '' // stops any playing video
  }, prefersReducedMotion ? 0 : 300)
  if (lastFocusBeforeOverlay && document.contains(lastFocusBeforeOverlay)) lastFocusBeforeOverlay.focus({ preventScroll: true })
}

function stepQuickLook(delta) {
  const list = state.filtered
  const index = list.findIndex((a) => a.id === state.openAssetId)
  if (index === -1 || list.length < 2) return
  openQuickLook(list[(index + delta + list.length) % list.length].id)
}

function quickLookPreview(asset) {
  const url = escapeHtml(asset.file_url)
  const thumb = asset.thumbnail_url ? escapeHtml(asset.thumbnail_url) : ''
  if (isVideoType(asset.file_type)) {
    return `<video src="${url}" ${thumb ? `poster="${thumb}"` : ''} controls preload="metadata" playsinline></video>`
  }
  if (thumb) return `<img src="${thumb}" alt="" />`
  if (isImageType(asset.file_type)) return `<img src="${url}" alt="" />`
  if (normalizeFileType(asset.file_type).includes('pdf')) return `<iframe src="${url}#view=FitH" title="Vista previa del PDF" loading="lazy"></iframe>`
  return `
    <div class="vc-ql__placeholder">
      ${icon(isArchiveType(asset.file_type) ? 'icon-archive' : 'icon-file')}
      <span>${escapeHtml(fileTypeLabel(asset.file_type))} · sin vista previa, descárgalo para abrirlo</span>
    </div>
  `
}

function relatedAssets(asset, limit = 4) {
  const brands = assetBrandIds(asset)
  return state.allAssets
    .filter((a) => a.id !== asset.id)
    .map((a) => {
      const sharedBrand = Array.from(assetBrandIds(a)).some((id) => brands.has(id))
      const sameCategory = a.material_type_id && a.material_type_id === asset.material_type_id
      return { a, score: (sharedBrand ? 2 : 0) + (sameCategory ? 1 : 0) }
    })
    .filter((r) => r.score > 0)
    .sort((x, y) => y.score - x.score || (parseDate(y.a.created_at) || 0) - (parseDate(x.a.created_at) || 0))
    .slice(0, limit)
    .map((r) => r.a)
}

function renderQuickLook(asset) {
  const index = state.filtered.findIndex((a) => a.id === asset.id)
  const nav = document.getElementById('ql-nav')
  nav.style.visibility = index === -1 || state.filtered.length < 2 ? 'hidden' : 'visible'
  document.getElementById('ql-position').textContent = index === -1 ? '' : `${index + 1} de ${state.filtered.length}`

  const title = assetTitle(asset)
  const isFav = state.favorites.has(asset.id)
  const materialType = state.materialTypesById.get(asset.material_type_id)
  const brandChips = Array.from(assetBrandIds(asset))
    .map((id) => state.brandsById.get(id))
    .filter(Boolean)
    .map((b) => `<button type="button" class="vc-chip vc-chip--link" onclick="closeQuickLook(); setOnlyFilter('brand', ${b.id})" title="Ver todo de ${escapeHtml(b.display_name)}">${escapeHtml(b.display_name)}</button>`)
    .join('')
  const related = relatedAssets(asset)
  const size = formatFileSize(asset.file_size)
  const canOpenOriginal = !isArchiveType(asset.file_type)

  document.getElementById('ql-body').innerHTML = `
    <div class="vc-ql__preview">${quickLookPreview(asset)}</div>
    <div class="vc-ql__content">
      <div>
        <div class="vc-ql__badges">
          <span class="vc-ql__badge">${escapeHtml(fileTypeLabel(asset.file_type))}</span>
          ${isNewAsset(asset) ? `<span class="vc-ql__badge vc-ql__badge--new">${icon('icon-sparkles')} Nuevo</span>` : ''}
        </div>
        <h2 class="vc-ql__title" id="ql-title">${escapeHtml(title)}</h2>
        ${asset.description ? `<p class="vc-ql__desc">${escapeHtml(asset.description)}</p>` : ''}
      </div>

      <div class="vc-ql__actions">
        <a class="vc-btn vc-btn--primary" href="${escapeHtml(asset.file_url)}" download onclick="trackDownload(${asset.id})">
          ${icon('icon-download')} Descargar${size ? ` · ${size}` : ''}
        </a>
        <button type="button" class="vc-btn vc-btn--ghost" onclick="copyAssetLink(${asset.id})">${icon('icon-link')} Copiar enlace</button>
        ${canOpenOriginal ? `<a class="vc-btn vc-btn--ghost" href="${escapeHtml(asset.file_url)}" target="_blank" rel="noopener">${icon('icon-external')} Abrir</a>` : ''}
        <button type="button" class="vc-btn vc-btn--ghost vc-btn--icon vc-ql__fav" data-fav-for="${asset.id}" aria-pressed="${isFav}" onclick="toggleFavorite(${asset.id})" title="Favorito" aria-label="Favorito">
          <svg class="vc-icon ${isFav ? 'vc-icon--fill' : ''}" aria-hidden="true"><use href="#icon-heart"></use></svg>
        </button>
      </div>

      <dl class="vc-ql__meta">
        <div><dt>Línea de producto</dt><dd>${brandChips || '—'}</dd></div>
        <div><dt>Categoría</dt><dd>${materialType
          ? `<button type="button" class="vc-chip vc-chip--link" onclick="closeQuickLook(); setOnlyFilter('mt', ${materialType.id})" title="Ver toda la categoría">${escapeHtml(materialType.display_name)}</button>`
          : '—'}</dd></div>
        <div><dt>Formato</dt><dd>${escapeHtml(fileTypeLabel(asset.file_type))}${size ? ` · ${size}` : ''}</dd></div>
        <div><dt>Publicado</dt><dd>${formatDate(asset.created_at)}</dd></div>
        ${asset.original_filename ? `<div class="vc-ql__meta-wide"><dt>Archivo</dt><dd class="vc-ql__filename">${escapeHtml(asset.original_filename)}</dd></div>` : ''}
      </dl>

      ${related.length ? `
        <section>
          <h3 class="vc-ql__section-title">Materiales relacionados</h3>
          <div class="vc-ql__related">
            ${related.map((r) => {
              const src = previewSourceFor(r)
              const rBrand = state.brandsById.get(r.brand_id)
              return `
                <button type="button" class="vc-related" onclick="openQuickLook(${r.id})">
                  <span class="vc-related__thumb">${src ? `<img src="${escapeHtml(src)}" alt="" loading="lazy" />` : icon(isArchiveType(r.file_type) ? 'icon-archive' : 'icon-file')}</span>
                  <span class="vc-related__text">
                    <span class="vc-related__title">${escapeHtml(assetTitle(r))}</span>
                    <span class="vc-related__meta">${escapeHtml(fileTypeLabel(r.file_type))}${rBrand ? ` · ${escapeHtml(rBrand.display_name)}` : ''}</span>
                  </span>
                </button>
              `
            }).join('')}
          </div>
        </section>
      ` : ''}
    </div>
  `
  document.getElementById('ql-body').scrollTop = 0
}

// ============================================
// Command palette (⌘K / Ctrl+K, or "/")
// ============================================
let paletteItems = []
let paletteIndex = 0

function openPalette() {
  const palette = document.getElementById('palette')
  if (!palette.hidden) return
  if (!document.getElementById('quicklook').hidden) closeQuickLook()
  lastFocusBeforeOverlay = document.activeElement
  palette.hidden = false
  requestAnimationFrame(() => requestAnimationFrame(() => palette.classList.add('is-open')))
  const input = document.getElementById('palette-input')
  input.value = ''
  renderPaletteResults()
  input.focus()
}

function closePalette() {
  const palette = document.getElementById('palette')
  if (palette.hidden) return
  palette.classList.remove('is-open')
  palette.hidden = true
  if (lastFocusBeforeOverlay && document.contains(lastFocusBeforeOverlay)) lastFocusBeforeOverlay.focus({ preventScroll: true })
}

function buildPaletteItems(rawQuery) {
  const query = normalizeText(rawQuery)
  const items = []

  if (!query) {
    const newCount = state.allAssets.filter(isNewAsset).length
    if (newCount) items.push({ group: 'Accesos rápidos', icon: 'icon-sparkles', label: `Novedades de los últimos ${NEW_WINDOW_DAYS} días`, hint: `${newCount} materiales`, run: () => toggleNewOnly(true) })
    const favCount = favoriteCount()
    if (favCount) items.push({ group: 'Accesos rápidos', icon: 'icon-heart', label: 'Mis favoritos', hint: `${favCount} guardados`, run: () => toggleFavoritesOnly(true) })
    ;[...state.allAssets]
      .sort((a, b) => (parseDate(b.created_at) || 0) - (parseDate(a.created_at) || 0))
      .slice(0, 6)
      .forEach((asset) => items.push(assetPaletteItem(asset, 'Subidos recientemente', '')))
    return items
  }

  const filterMatches = []
  state.brands.forEach((b) => { if (normalizeText(b.display_name).includes(query)) filterMatches.push({ group: 'Líneas de producto', icon: 'icon-tag', label: b.display_name, labelHtml: highlight(b.display_name, rawQuery), hint: `${countAssets((a) => assetBrandIds(a).has(b.id))} materiales`, run: () => setOnlyFilter('brand', b.id) }) })
  state.materialTypes.forEach((mt) => { if (normalizeText(mt.display_name).includes(query)) filterMatches.push({ group: 'Categorías', icon: 'icon-layers', label: mt.display_name, labelHtml: highlight(mt.display_name, rawQuery), hint: `${countAssets((a) => a.material_type_id === mt.id)} materiales`, run: () => setOnlyFilter('mt', mt.id) }) })
  state.fileTypeFacets.forEach((f) => { if (normalizeText(f.label).includes(query) || f.id.includes(query)) filterMatches.push({ group: 'Formatos', icon: 'icon-file', label: f.label, labelHtml: highlight(f.label, rawQuery), hint: `${f.count} materiales`, run: () => setOnlyFilter('ft', f.id) }) })
  items.push(...filterMatches.slice(0, 6))

  state.allAssets
    .map((asset) => {
      const title = normalizeText(assetTitle(asset))
      const other = normalizeText(`${asset.original_filename || ''} ${asset.description || ''}`)
      const score = title.startsWith(query) ? 3 : title.includes(query) ? 2 : other.includes(query) ? 1 : 0
      return { asset, score }
    })
    .filter((r) => r.score > 0)
    .sort((x, y) => y.score - x.score || (parseDate(y.asset.created_at) || 0) - (parseDate(x.asset.created_at) || 0))
    .slice(0, 8)
    .forEach((r) => items.push(assetPaletteItem(r.asset, 'Materiales', rawQuery)))

  return items
}

function assetPaletteItem(asset, group, rawQuery) {
  const brand = state.brandsById.get(asset.brand_id)
  const title = assetTitle(asset)
  return {
    group,
    thumb: previewSourceFor(asset),
    icon: isArchiveType(asset.file_type) ? 'icon-archive' : 'icon-file',
    label: title,
    labelHtml: highlight(title, rawQuery),
    hint: [fileTypeLabel(asset.file_type), brand && brand.display_name, formatFileSize(asset.file_size)].filter(Boolean).join(' · '),
    action: 'Vista rápida',
    run: () => openQuickLook(asset.id),
  }
}

function renderPaletteResults() {
  const rawQuery = document.getElementById('palette-input').value.trim()
  paletteItems = buildPaletteItems(rawQuery)
  paletteIndex = 0
  const results = document.getElementById('palette-results')

  if (!paletteItems.length) {
    results.innerHTML = `<div class="vc-palette__empty">Nada coincide con “${escapeHtml(rawQuery)}”. Prueba con el nombre de una línea, una categoría o un formato (p. ej. “pdf”).</div>`
    return
  }

  let lastGroup = null
  results.innerHTML = paletteItems.map((item, i) => {
    const header = item.group !== lastGroup ? `<div class="vc-palette__group">${escapeHtml(item.group)}</div>` : ''
    lastGroup = item.group
    return `${header}
      <button type="button" class="vc-palette__item" id="palette-item-${i}" role="option" aria-selected="${i === 0}"
              onmousemove="setPaletteIndex(${i})" onclick="runPaletteItem(${i})">
        <span class="vc-palette__item-icon">${item.thumb ? `<img src="${escapeHtml(item.thumb)}" alt="" loading="lazy" />` : icon(item.icon)}</span>
        <span class="vc-palette__item-text">
          <span class="vc-palette__item-label">${item.labelHtml || escapeHtml(item.label)}</span>
          ${item.hint ? `<span class="vc-palette__item-hint">${escapeHtml(item.hint)}</span>` : ''}
        </span>
        <span class="vc-palette__item-action">${escapeHtml(item.action || 'Aplicar')} ↵</span>
      </button>`
  }).join('')
}

function setPaletteIndex(i) {
  if (i === paletteIndex) return
  document.getElementById(`palette-item-${paletteIndex}`)?.setAttribute('aria-selected', 'false')
  paletteIndex = i
  const el = document.getElementById(`palette-item-${paletteIndex}`)
  if (el) {
    el.setAttribute('aria-selected', 'true')
    el.scrollIntoView({ block: 'nearest' })
  }
}

function runPaletteItem(i) {
  const item = paletteItems[i]
  if (!item) return
  closePalette()
  item.run()
}

function onPaletteKeydown(event) {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    if (paletteItems.length) setPaletteIndex((paletteIndex + 1) % paletteItems.length)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    if (paletteItems.length) setPaletteIndex((paletteIndex - 1 + paletteItems.length) % paletteItems.length)
  } else if (event.key === 'Enter') {
    event.preventDefault()
    runPaletteItem(paletteIndex)
  } else if (event.key === 'Escape') {
    event.preventDefault()
    closePalette()
  } else if (event.key === 'Tab') {
    event.preventDefault() // keep focus in the dialog
  }
}

// ============================================
// Keyboard, focus trap, links, toasts
// ============================================
function isTypingTarget(el) {
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)
}

function trapFocus(event, container) {
  const focusable = Array.from(container.querySelectorAll('a[href], button:not([disabled]), iframe, video[controls], [tabindex]:not([tabindex="-1"])'))
    .filter((el) => el.offsetParent !== null || el === document.activeElement)
  if (!focusable.length) return
  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}

function onGlobalKeydown(event) {
  const paletteOpen = !document.getElementById('palette').hidden
  const quickLookOpen = !document.getElementById('quicklook').hidden

  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    if (paletteOpen) closePalette()
    else openPalette()
    return
  }
  if (paletteOpen) return // the palette input handles its own keys

  if (quickLookOpen) {
    if (event.key === 'Escape') {
      event.preventDefault()
      closeQuickLook()
    } else if (event.key === 'ArrowRight' && !isTypingTarget(event.target)) {
      stepQuickLook(1)
    } else if (event.key === 'ArrowLeft' && !isTypingTarget(event.target)) {
      stepQuickLook(-1)
    } else if (event.key === 'Tab') {
      trapFocus(event, document.querySelector('#quicklook .vc-drawer__panel'))
    }
    return
  }

  if (event.key === '/' && !isTypingTarget(event.target)) {
    event.preventDefault()
    openPalette()
  }
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const textarea = document.createElement('textarea')
      textarea.value = text
      textarea.setAttribute('readonly', '')
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      const ok = document.execCommand('copy')
      textarea.remove()
      return ok
    } catch {
      return false
    }
  }
}

async function copyViewLink() {
  const qs = currentViewParams({ includeAsset: false }).toString()
  const url = `${window.location.origin}${window.location.pathname}${qs ? `?${qs}` : ''}`
  const ok = await copyText(url)
  showToast(ok ? 'Enlace copiado: quien lo abra verá esta misma vista filtrada.' : 'No se pudo copiar. Copia la dirección de la barra del navegador.')
}

async function copyAssetLink(assetId) {
  const url = `${window.location.origin}${window.location.pathname}?asset=${assetId}`
  const ok = await copyText(url)
  showToast(ok ? 'Enlace al material copiado' : 'No se pudo copiar el enlace')
}

let toastTimer = null
function showToast(message) {
  const toast = document.getElementById('toast')
  toast.textContent = message
  toast.classList.add('is-visible')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 2600)
}

// ---- Panel/group collapse ----
function toggleFilterGroup(groupId) {
  const group = document.getElementById(groupId)
  setGroupExpanded(groupId, group.classList.contains('is-collapsed'))
}

function toggleFilters() {
  const panel = document.getElementById('filters-panel')
  withTransition(() => {
    const collapsed = panel.classList.toggle('is-collapsed')
    panel.querySelector('.vc-filters__toggle').setAttribute('aria-expanded', String(!collapsed))
  })
}

scrollObserver.observe(document.getElementById('scroll-sentinel'))
loadInitialData()
