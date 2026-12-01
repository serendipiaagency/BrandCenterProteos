// ============================================
// Brand Center PBSerum v2 — Catalog, wired to the real backend.
// Same endpoints, same auth/token scheme as public/static/catalog.js
// (checkAuth/catalog_token, /api/public/*, trackDownload) — this file
// only replaces the front end (filtering/search/infinite scroll UX),
// not the API or the access-control logic.
// ============================================

// ---- Auth (identical mechanism to catalog.js) ----
const checkAuth = async () => {
  const token = localStorage.getItem('catalog_token') || sessionStorage.getItem('catalog_token')
  const redirectTarget = encodeURIComponent(window.location.pathname + window.location.search)
  const loginUrl = `/login?redirect=${redirectTarget}`

  if (!token) {
    window.location.href = loginUrl
    return false
  }

  try {
    const response = await axios.post('/api/public/verify-token', { token })
    if (!response.data.valid) {
      localStorage.removeItem('catalog_token')
      sessionStorage.removeItem('catalog_token')
      localStorage.removeItem('catalog_user')
      sessionStorage.removeItem('catalog_user')
      window.location.href = loginUrl
      return false
    }
    if (response.data.user) {
      const userJson = JSON.stringify(response.data.user)
      localStorage.setItem('catalog_user', userJson)
      sessionStorage.setItem('catalog_user', userJson)
    }
    return true
  } catch (error) {
    window.location.href = loginUrl
    return false
  }
}

// ---- API (same endpoints/headers as catalog.js's `api` object) ----
const api = {
  getToken() {
    return localStorage.getItem('catalog_token') || sessionStorage.getItem('catalog_token')
  },
  getHeaders() {
    const token = this.getToken()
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
  // signed-in user can see (brand/region access, draft visibility). We
  // fetch the full accessible set once and do search/filter/pagination
  // client-side — the endpoint has no LIMIT today, same as catalog.js.
  async getAssets() {
    const response = await axios.get(`/api/public/assets?_t=${Date.now()}`, { headers: this.getHeaders() })
    return response.data.assets || []
  },
}

const trackDownload = async (assetId) => {
  try {
    const catalogUser = JSON.parse(localStorage.getItem('catalog_user') || sessionStorage.getItem('catalog_user') || '{}')
    const userId = catalogUser.id
    if (!userId) return
    await axios.post('/api/analytics/track/download', { assetId: parseInt(assetId, 10), userId: parseInt(userId, 10) })
  } catch (error) {
    console.error('❌ Failed to track download:', error)
  }
}

// ---- File type helpers (same classification as catalog.js's getFileIcon/getFileColor) ----
function normalizeFileType(fileType) {
  return (fileType || '').toLowerCase()
}
function fileTypeLabel(fileType) {
  const ft = normalizeFileType(fileType)
  if (!ft) return '—'
  if (ft.includes('pdf')) return 'PDF'
  if (ft.includes('image') || /jpg|jpeg|png|webp|gif|svg/.test(ft)) return ft.toUpperCase().replace('IMAGE/', '') || 'Imagen'
  if (ft.includes('video') || /mp4|mov|avi/.test(ft)) return ft.toUpperCase().replace('VIDEO/', '') || 'Vídeo'
  if (ft.includes('zip') || ft.includes('rar') || ft.includes('7z')) return 'ZIP'
  if (/doc|docx|ppt|pptx|xls|xlsx/.test(ft)) return ft.toUpperCase()
  return ft.toUpperCase()
}
function isImageType(fileType) {
  const ft = normalizeFileType(fileType)
  return ft.includes('image') || /jpg|jpeg|png|webp|gif/.test(ft)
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

// ---- State ----
const state = {
  brands: [],
  brandsById: new Map(),
  materialTypes: [],
  materialTypesById: new Map(),
  fileTypeFacets: [], // [{ id: 'pdf', label: 'PDF', count }]
  allAssets: [],
  filtered: [],
  visibleCount: 0,
  pageSize: 12,
  searchQuery: '',
  selectedBrandIds: new Set(),
  selectedMaterialTypeIds: new Set(),
  selectedFileTypes: new Set(),
  favoritesOnly: false,
  // Favorites are NOT a backend feature today (confirmed in the UX audit:
  // no favorites table/endpoint exists) — stored per-browser only. This is
  // an honest placeholder for the real "favoritos" feature in the plan,
  // not a finished synced feature.
  favorites: new Set(JSON.parse(localStorage.getItem('v2_favorites') || '[]')),
}

// ---- Data loading ----
async function loadInitialData() {
  const ok = await checkAuth()
  if (!ok) return

  const [brands, materialTypes, assets] = await Promise.all([
    api.getBrands(),
    api.getMaterialTypes(),
    api.getAssets(),
  ])

  state.brands = brands
  state.materialTypes = materialTypes
  state.allAssets = assets
  brands.forEach((b) => state.brandsById.set(b.id, b))
  materialTypes.forEach((mt) => state.materialTypesById.set(mt.id, mt))

  // Build the file-type facet from what's actually in the accessible
  // asset list (there's no lookup table for this, it's a free-text
  // column on assets — see migrations/0001_initial_schema.sql).
  const counts = new Map()
  assets.forEach((a) => {
    const key = normalizeFileType(a.file_type) || 'otro'
    counts.set(key, (counts.get(key) || 0) + 1)
  })
  state.fileTypeFacets = Array.from(counts.entries())
    .map(([key, count]) => ({ id: key, label: fileTypeLabel(key), count }))
    .sort((a, b) => b.count - a.count)

  // Deep-link pre-selection, mirroring window.BRAND_FILTER / CATEGORY_FILTER
  // from /brand/:brandName and /category/:categoryName.
  if (window.BRAND_FILTER) {
    const match = brands.find((b) => b.name === window.BRAND_FILTER || b.display_name === window.BRAND_FILTER)
    if (match) state.selectedBrandIds.add(match.id)
  }
  if (window.CATEGORY_FILTER) {
    const match = materialTypes.find((mt) => mt.name === window.CATEGORY_FILTER || mt.display_name === window.CATEGORY_FILTER)
    if (match) state.selectedMaterialTypeIds.add(match.id)
  }

  renderFilterPanel()
  applyFilters()
}

// ---- Filter panel (built once from real data; only classes/badges change afterwards) ----
function renderFilterPanel() {
  renderGroup('options-linea', 'badge-linea', state.brands.map((b) => ({ id: b.id, label: b.display_name, count: countAssets((a) => assetBrandIds(a).has(b.id)) })), state.selectedBrandIds, 'brand')
  renderGroup('options-categoria', 'badge-categoria', state.materialTypes.map((mt) => ({ id: mt.id, label: mt.display_name, count: countAssets((a) => a.material_type_id === mt.id) })), state.selectedMaterialTypeIds, 'mt')
  renderGroup('options-tipo', 'badge-tipo', state.fileTypeFacets, state.selectedFileTypes, 'ft')

  // If a deep link pre-selected a group, open it instead of leaving it
  // collapsed with a badge the viewer has to notice first.
  ;[['group-linea', state.selectedBrandIds], ['group-categoria', state.selectedMaterialTypeIds], ['group-tipo', state.selectedFileTypes]].forEach(([groupId, set]) => {
    if (set.size > 0) {
      const group = document.getElementById(groupId)
      group.classList.remove('is-collapsed')
      group.querySelector('.vc-filter-group__label').setAttribute('aria-expanded', 'true')
    }
  })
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

function renderGroup(optionsContainerId, badgeId, options, selectedSet, kind) {
  const container = document.getElementById(optionsContainerId)
  if (options.length === 0) {
    container.innerHTML = `<p style="font-size: var(--font-size-xs); color: var(--color-text-muted); padding: var(--space-1) var(--space-2);">No hay materiales accesibles en este grupo.</p>`
    return
  }
  container.innerHTML = options.map((opt) => {
    const checkboxId = `cb-${kind}-${opt.id}`
    const checked = selectedSet.has(kind === 'ft' ? opt.id : Number(opt.id))
    return `
      <label class="vc-filter-option">
        <input type="checkbox" id="${checkboxId}" data-kind="${kind}" data-id="${escapeHtml(String(opt.id))}" data-label="${escapeHtml(opt.label)}" ${checked ? 'checked' : ''} onchange="toggleFilterValue(this)" />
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

function toggleFilterValue(checkbox) {
  const kind = checkbox.dataset.kind
  const set = selectedSetFor(kind)
  const id = kind === 'ft' ? checkbox.dataset.id : Number(checkbox.dataset.id)
  if (checkbox.checked) set.add(id)
  else set.delete(id)
  applyFilters()
}

function removeActiveFilter(kind, rawId) {
  const set = selectedSetFor(kind)
  const id = kind === 'ft' ? rawId : Number(rawId)
  set.delete(id)
  const cb = document.getElementById(`cb-${kind}-${rawId}`)
  if (cb) cb.checked = false
  applyFilters()
}

function clearFilters() {
  state.selectedBrandIds.clear()
  state.selectedMaterialTypeIds.clear()
  state.selectedFileTypes.clear()
  state.favoritesOnly = false
  state.searchQuery = ''
  document.getElementById('search-input').value = ''
  document.querySelectorAll('.vc-filter-group input[type="checkbox"]').forEach((cb) => { cb.checked = false })
  document.getElementById('favorites-toggle').classList.remove('is-active')
  onSearchInput()
}

function toggleFavoritesOnly() {
  state.favoritesOnly = !state.favoritesOnly
  document.getElementById('favorites-toggle').style.background = state.favoritesOnly ? 'var(--accent-500)' : 'rgba(255,255,255,.14)'
  applyFilters()
}

function toggleFavorite(assetId, btn) {
  const isFav = state.favorites.has(assetId)
  if (isFav) state.favorites.delete(assetId)
  else state.favorites.add(assetId)
  localStorage.setItem('v2_favorites', JSON.stringify(Array.from(state.favorites)))
  btn.setAttribute('aria-pressed', String(!isFav))
  btn.querySelector('svg').classList.toggle('vc-icon--fill', !isFav)
  if (state.favoritesOnly && isFav) applyFilters() // un-favoriting while viewing favorites-only removes it live
}

// ---- Search (filters the grid AND surfaces matching filter options, like the mockup) ----
function onSearchInput() {
  state.searchQuery = document.getElementById('search-input').value.trim()
  filterOptionsBySearch()
  applyFilters()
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
    if (query && anyMatch) {
      group.classList.remove('is-collapsed')
      group.querySelector('.vc-filter-group__label').setAttribute('aria-expanded', 'true')
    }
  })
}

// ---- Core filtering (real data, client-side) ----
function applyFilters() {
  const query = normalizeText(state.searchQuery)
  state.filtered = state.allAssets.filter((asset) => {
    if (state.selectedBrandIds.size > 0) {
      const ids = assetBrandIds(asset)
      const match = Array.from(state.selectedBrandIds).some((id) => ids.has(id))
      if (!match) return false
    }
    if (state.selectedMaterialTypeIds.size > 0 && !state.selectedMaterialTypeIds.has(asset.material_type_id)) return false
    if (state.selectedFileTypes.size > 0 && !state.selectedFileTypes.has(normalizeFileType(asset.file_type))) return false
    if (state.favoritesOnly && !state.favorites.has(asset.id)) return false
    if (query) {
      const haystack = normalizeText(`${asset.title || ''} ${asset.original_filename || ''}`)
      if (!haystack.includes(query)) return false
    }
    return true
  })

  state.visibleCount = Math.min(state.pageSize, state.filtered.length)
  updateGroupBadges()
  renderActiveChips()
  renderResultCount()
  renderGrid()
  updateSentinel()
}

function updateGroupBadges() {
  document.getElementById('badge-linea').textContent = state.selectedBrandIds.size || ''
  document.getElementById('badge-categoria').textContent = state.selectedMaterialTypeIds.size || ''
  document.getElementById('badge-tipo').textContent = state.selectedFileTypes.size || ''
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
  if (!entries.length && !state.favoritesOnly) {
    container.style.display = 'none'
    container.innerHTML = ''
    return
  }
  container.style.display = 'flex'
  const chips = entries.map((e) => `
    <button class="vc-active-chip" onclick="removeActiveFilter('${e.kind}', '${escapeHtml(String(e.id))}')" title="Quitar filtro">
      ${escapeHtml(e.label)}
      <svg class="vc-icon" style="width:.7em;height:.7em;"><use href="#icon-close"></use></svg>
    </button>
  `)
  if (state.favoritesOnly) {
    chips.push(`
      <button class="vc-active-chip" onclick="toggleFavoritesOnly()" title="Quitar filtro">
        Solo favoritos
        <svg class="vc-icon" style="width:.7em;height:.7em;"><use href="#icon-close"></use></svg>
      </button>
    `)
  }
  chips.push('<button class="vc-active-chip vc-active-chip--clear" onclick="clearFilters()">Limpiar todo</button>')
  container.innerHTML = chips.join('')
}

// ---- Grid + infinite scroll ----
function renderGrid() {
  const grid = document.getElementById('asset-grid')
  if (state.filtered.length === 0) {
    grid.innerHTML = `
      <div class="vc-empty" style="grid-column: 1 / -1;">
        <div class="vc-empty__icon"><svg class="vc-icon" style="width:1em;height:1em;"><use href="#icon-search"></use></svg></div>
        <p>No se encontraron materiales con estos filtros.</p>
        <button class="vc-btn vc-btn--ghost" onclick="clearFilters()" style="margin-top: var(--space-3);">Limpiar filtros</button>
      </div>
    `
    return
  }
  grid.innerHTML = state.filtered.slice(0, state.visibleCount).map(renderCard).join('')
}

function renderCard(asset) {
  const brand = state.brandsById.get(asset.brand_id)
  const materialType = state.materialTypesById.get(asset.material_type_id)
  const previewSrc = asset.thumbnail_url || (isImageType(asset.file_type) ? asset.file_url : null)
  const isFav = state.favorites.has(asset.id)
  const icon = isArchiveType(asset.file_type) ? 'icon-archive' : 'icon-file'
  const sizeLabel = formatFileSize(asset.file_size)

  return `
    <article class="vc-card">
      <div class="vc-card__preview" style="${previewSrc ? '' : 'background:var(--brand-50);'}">
        ${previewSrc
          ? `<img src="${escapeHtml(previewSrc)}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover;" />`
          : `<svg class="vc-icon" style="width:2.5rem;height:2.5rem;color:var(--brand-300);"><use href="#${icon}"></use></svg>`
        }
        <span class="vc-card__filetype">${escapeHtml(fileTypeLabel(asset.file_type))}</span>
        <button class="vc-card__favorite" aria-pressed="${isFav}" onclick="toggleFavorite(${asset.id}, this)" title="Favorito">
          <svg class="vc-icon ${isFav ? 'vc-icon--fill' : ''}"><use href="#icon-heart"></use></svg>
        </button>
      </div>
      <div class="vc-card__body">
        <h3 class="vc-card__title">${escapeHtml(asset.title || asset.original_filename)}</h3>
        <div class="vc-card__meta">
          ${brand ? `<span class="vc-chip">${escapeHtml(brand.display_name)}</span>` : ''}
          ${materialType ? `<span class="vc-chip">${escapeHtml(materialType.display_name)}</span>` : ''}
        </div>
        <div class="vc-card__footer">
          <span class="vc-card__size">${sizeLabel}</span>
          <a class="vc-btn vc-btn--icon vc-btn--ghost" href="${escapeHtml(asset.file_url)}" download title="Descargar" onclick="trackDownload(${asset.id})">
            <svg class="vc-icon"><use href="#icon-download"></use></svg>
          </a>
        </div>
      </div>
    </article>
  `
}

let isLoadingMore = false
function updateSentinel() {
  const sentinel = document.getElementById('scroll-sentinel')
  if (state.filtered.length === 0 || state.visibleCount >= state.filtered.length) {
    if (state.filtered.length > 0) {
      sentinel.style.display = 'flex'
      sentinel.classList.add('vc-scroll-sentinel--end')
      sentinel.innerHTML = 'Has llegado al final — no hay más materiales que coincidan con estos filtros.'
    } else {
      sentinel.style.display = 'none'
    }
  } else {
    sentinel.style.display = 'flex'
    sentinel.classList.remove('vc-scroll-sentinel--end')
    sentinel.innerHTML = '<div class="vc-spinner"></div> Cargando más materiales…'
  }
}

const scrollObserver = new IntersectionObserver((entries) => {
  if (!entries[0].isIntersecting || isLoadingMore) return
  if (state.visibleCount >= state.filtered.length) return
  isLoadingMore = true
  state.visibleCount = Math.min(state.visibleCount + state.pageSize, state.filtered.length)
  renderGrid()
  updateSentinel()
  isLoadingMore = false
}, { rootMargin: '300px' })
scrollObserver.observe(document.getElementById('scroll-sentinel'))

// ---- Panel/group collapse (same generic behavior as the preview mockup) ----
function toggleFilterGroup(groupId) {
  const group = document.getElementById(groupId)
  const collapsed = group.classList.toggle('is-collapsed')
  group.querySelector('.vc-filter-group__label').setAttribute('aria-expanded', String(!collapsed))
}

function toggleFilters() {
  const panel = document.getElementById('filters-panel')
  const collapsed = panel.classList.toggle('is-collapsed')
  panel.querySelector('.vc-filters__toggle').setAttribute('aria-expanded', String(!collapsed))
}

loadInitialData()
