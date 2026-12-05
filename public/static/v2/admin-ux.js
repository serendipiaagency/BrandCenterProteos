// Brand Center v2 — admin panel UX layer (on top of app.js, admin-tools.js
// and admin-people.js):
//   · Inicio: real metrics, quick actions, "Necesita atención", recent
//     uploads and most downloaded materials.
//   · Biblioteca: one filter bar (search, line, category, type, status,
//     visibility, order), compact cards or a list, countries per material.
//   · Quick search (⌘K / Ctrl+K): pages, materials and users.
//   · Mobile: off-canvas menu.
;(function () {
  'use strict'

  const esc = (v) => (typeof adEscape === 'function' ? adEscape(v) : String(v == null ? '' : v))
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const perms = () => state.currentUser?.permissions || []
  const has = (p) => perms().includes(p)
  const store = {
    get(k, d) {
      try {
        const v = localStorage.getItem(k)
        return v === null ? d : v
      } catch {
        return d
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, v)
      } catch {
        /* private mode */
      }
    },
  }
  const parseDate = (v) => (v ? new Date(String(v).replace(' ', 'T') + (String(v).includes('Z') || String(v).includes('+') ? '' : 'Z')) : null)
  const ago = (v) => {
    const d = parseDate(v)
    if (!d || isNaN(d)) return ''
    const days = Math.floor((Date.now() - d.getTime()) / 86400000)
    if (days <= 0) return 'hoy'
    if (days === 1) return 'ayer'
    if (days < 30) return `hace ${days} días`
    return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
  }
  const size = (b) => (typeof formatFileSize === 'function' ? formatFileSize(b) : `${Math.round((b || 0) / 1024)} KB`)
  const kindOf = (a) => {
    const t = String(a.file_type || '').toLowerCase()
    const ext = (String(a.original_filename || '').match(/\.([a-z0-9]{1,5})$/i) || [])[1]?.toLowerCase() || ''
    if (t.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'psb', 'psd', 'ai', 'eps'].includes(ext)) return ['image', 'Imagen', ext || 'img']
    if (t.startsWith('video/') || ['mp4', 'mov', 'webm', 'm4v'].includes(ext)) return ['video', 'Vídeo', ext || 'mp4']
    if (t === 'application/pdf' || ext === 'pdf') return ['pdf', 'PDF', 'pdf']
    if (/zip|compressed/.test(t) || ['zip', 'rar', '7z'].includes(ext)) return ['zip', 'ZIP', ext || 'zip']
    if (/presentation|powerpoint/.test(t) || ['ppt', 'pptx', 'key'].includes(ext)) return ['slides', 'Presentación', ext]
    if (/word|document/.test(t) || ['doc', 'docx'].includes(ext)) return ['doc', 'Documento', ext]
    return ['other', 'Otro', ext || '—']
  }
  const MOD = /Mac|iPhone|iPad/.test(navigator.platform || '') ? '⌘' : 'Ctrl'
  const KIND_ICON = { image: 'fa-image', video: 'fa-film', pdf: 'fa-file-pdf', zip: 'fa-file-zipper', slides: 'fa-file-powerpoint', doc: 'fa-file-word', other: 'fa-file' }

  let geo = null
  const geoReady = () => {
    if (!geo && window.BCGeo) BCGeo.load().then((g) => {
      geo = g
      if (state.currentPage === 'assets') render()
    }).catch(() => {})
  }
  const countriesLabel = (codes) => {
    if (!codes || !codes.length) return ''
    if (!geo) return `${codes.length} países`
    const all = geo.reduce((n, r) => n + r.countries.length, 0)
    if (codes.length >= all) return 'Todos los países'
    if (codes.length <= 2) return codes.map((c) => geo.flatMap((r) => r.countries).find((x) => x.code === c)?.name_es || c).join(', ')
    const full = geo.filter((r) => r.countries.every((c) => codes.includes(c.code)))
    if (full.length && full.reduce((n, r) => n + r.countries.length, 0) === codes.length) {
      if (full.length === geo.length - 1) return `Todos menos ${geo.find((r) => !full.includes(r)).name_es}`
      if (full.length > 2) return `${full.length} regiones`
      return full.map((r) => r.name_es).join(', ')
    }
    return `${codes.length} países`
  }

  // ============================================================
  // Inicio
  // ============================================================
  const Home = {
    data: null,
    async load() {
      if (this._loading) return
      this._loading = true
      const [quality, zone, stats] = await Promise.all([
        has('assets.manage') ? axios.get('/api/admin/catalog-quality').then((r) => r.data).catch(() => null) : null,
        has('analytics.view') ? axios.get('/api/admin/zone-stats?days=30').then((r) => r.data).catch(() => null) : null,
        axios.get('/api/stats').then((r) => r.data).catch(() => null),
      ])
      this.data = { quality, zone, stats }
      this._loading = false
      render()
    },
    render() {
      if (!this.data) this.load()
      geoReady()
      const d = this.data || {}
      const first = String(state.currentUser?.name || '').split(' ')[0]
      const assets = state.assets || []
      const published = assets.filter((a) => a.status !== 'draft')
      const newThisMonth = published.filter((a) => {
        const t = parseDate(a.created_at)
        return t && Date.now() - t.getTime() < 30 * 86400000
      })
      const z = d.zone?.summary
      const q = d.quality
      const issues = (q?.checks || []).filter((c) => c.count && ['high', 'medium'].includes(c.severity))
      const kpi = (value, label, hint, onclick) => `
        <button type="button" class="ux-kpi" ${onclick ? `onclick="${onclick}"` : 'disabled'}>
          <span class="ux-kpi__value">${value ?? '—'}</span>
          <span class="ux-kpi__label">${label}</span>
          ${hint ? `<span class="ux-kpi__hint">${hint}</span>` : ''}
        </button>`
      const action = (icon, label, onclick, primary) => `<button type="button" class="ux-action ${primary ? 'is-primary' : ''}" onclick="${onclick}"><i class="fas ${icon}" aria-hidden="true"></i><span>${label}</span></button>`
      const LABELS = {
        no_thumbnail: 'sin miniatura', no_line: 'sin línea de producto', no_countries: 'sin países', no_category: 'sin categoría',
        no_language: 'sin idioma', duplicate_title: 'con títulos repetidos', language_mismatch: 'con idioma dudoso',
      }
      const top = d.zone?.topDownloads || []
      return `
        <div class="ux-home">
          <header class="ux-home__head">
            <div>
              <h1 class="page-title">Hola, ${esc(first)}</h1>
              <p class="page-subtitle">${new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })} · Esto es lo que pasa en el Brand Center.</p>
            </div>
          </header>

          ${has('assets.manage') || has('users.manage') ? `
            <div class="ux-actions">
              ${has('assets.manage') ? action('fa-upload', 'Subir material', 'navigateTo(\'assets\'); openUploadModal()', true) : ''}
              ${has('assets.manage') ? action('fa-layer-group', 'Subida múltiple', 'navigateTo(\'assets\'); BCAdmin.multi.open()') : ''}
              ${has('users.manage') ? action('fa-user-plus', 'Nuevo usuario', 'navigateTo(\'users\'); setTimeout(() => BCAdmin.people.edit(), 400)') : ''}
              ${has('assets.manage') ? action('fa-box-open', 'Crear kit', 'navigateTo(\'kits\'); setTimeout(() => BCAdmin.kits.edit(), 400)') : ''}
              <span class="ux-action-search">${action('fa-magnifying-glass', `Buscar <kbd>${MOD} K</kbd>`, 'BCAdmin.palette.open()')}</span>
            </div>` : ''}

          <div class="ux-kpis">
            ${kpi(published.length, 'materiales publicados', newThisMonth.length ? `+${newThisMonth.length} en 30 días` : '', "navigateTo('assets')")}
            ${z ? kpi(z.downloads, 'descargas en 30 días', `${z.activeUsers} distribuidores activos`, "navigateTo('zone')") : ''}
            ${z ? kpi(z.logins, 'accesos en 30 días', `${z.users} distribuidores en total`, "navigateTo('zone')") : ''}
            ${q ? kpi(`${q.score}<small>/100</small>`, 'calidad del catálogo', issues.length ? `${issues.reduce((n, c) => n + c.count, 0)} cosas por revisar` : 'todo en orden', "navigateTo('quality')") : ''}
          </div>

          <div class="ux-home__grid">
            ${q ? `
              <section class="ux-panel">
                <h2 class="ux-panel__title"><i class="fas fa-circle-exclamation" aria-hidden="true"></i> Necesita atención</h2>
                ${issues.length ? `<ul class="ux-list">${issues.map((c) => `
                  <li><button type="button" onclick="navigateTo('quality'); BCAdmin.quality.open='${c.id}'; render()">
                    <span class="ux-dot ux-dot--${c.severity}"></span><strong>${c.count}</strong> ${c.count === 1 ? 'material' : 'materiales'} ${LABELS[c.id] || c.id}
                    <i class="fas fa-chevron-right" aria-hidden="true"></i></button></li>`).join('')}</ul>`
                  : '<p class="ux-empty"><i class="fas fa-circle-check"></i> Nada pendiente.</p>'}
              </section>` : ''}

            <section class="ux-panel">
              <h2 class="ux-panel__title"><i class="fas fa-clock" aria-hidden="true"></i> Últimos materiales</h2>
              <ul class="ux-list ux-list--assets">
                ${published.slice(0, 6).map((a) => `
                  <li><button type="button" onclick="openAssetEditModal(${a.id})">
                    <span class="ux-thumb">${a.thumbnail_url ? `<img src="${esc(a.thumbnail_url)}" alt="" loading="lazy">` : `<i class="fas ${KIND_ICON[kindOf(a)[0]]}"></i>`}</span>
                    <span class="ux-list__text"><strong>${esc(a.title || a.original_filename)}</strong><small>${esc(a.brand_name || '')} · ${ago(a.created_at)}</small></span>
                  </button></li>`).join('') || '<li class="ux-empty">Todavía no hay materiales.</li>'}
              </ul>
            </section>

            ${d.zone ? `
              <section class="ux-panel">
                <h2 class="ux-panel__title"><i class="fas fa-arrow-trend-up" aria-hidden="true"></i> Lo más descargado (30 días)</h2>
                ${top.length ? `<ol class="ux-rank">${top.slice(0, 6).map((t) => `<li><span>${esc(t.title || '#' + t.asset_id)}</span><strong>${t.n}</strong></li>`).join('')}</ol>` : '<p class="ux-empty">Sin descargas en este periodo.</p>'}
              </section>` : ''}
          </div>
        </div>`
    },
  }

  // ============================================================
  // Biblioteca
  // ============================================================
  const Lib = {
    f: { q: '', line: '', category: '', kind: '', status: '', visibility: '', sort: 'recent' },
    view: store.get('bc_admin_lib_view', 'grid'),
    limit: 48,

    set(key, value) {
      this.f[key] = value
      this.limit = 48
      this.paintResults()
    },
    setView(view) {
      this.view = view
      store.set('bc_admin_lib_view', view)
      render()
    },
    clear() {
      this.f = { q: '', line: '', category: '', kind: '', status: '', visibility: '', sort: 'recent' }
      render()
    },
    active() {
      const f = this.f
      return !!(f.q || f.line || f.category || f.kind || f.status || f.visibility)
    },

    filtered() {
      const f = this.f
      const q = norm(f.q).trim()
      const list = (state.assets || []).filter((a) => {
        if (f.line && a.brand_id !== Number(f.line) && !(a.brand_ids || []).includes(Number(f.line))) return false
        if (f.category && String(a.material_type_id || '') !== f.category) return false
        if (f.kind && kindOf(a)[0] !== f.kind) return false
        if (f.status === 'published' && a.status === 'draft') return false
        if (f.status === 'draft' && a.status !== 'draft') return false
        if (f.visibility === 'private' && a.visibility !== 'private') return false
        if (f.visibility === 'public' && a.visibility === 'private') return false
        if (q && !norm(`${a.id} ${a.title} ${a.original_filename} ${a.description || ''} ${a.brand_name || ''}`).includes(q)) return false
        return true
      })
      const t = (a) => parseDate(a.created_at)?.getTime() || 0
      const sorters = {
        recent: (a, b) => t(b) - t(a),
        oldest: (a, b) => t(a) - t(b),
        az: (a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'es'),
        size: (a, b) => (b.file_size || 0) - (a.file_size || 0),
      }
      return list.sort(sorters[f.sort] || sorters.recent)
    },

    select(key, label, options) {
      return `<label class="ux-field"><span class="ux-sr">${label}</span>
        <select class="form-input" aria-label="${label}" onchange="BCAdmin.lib.set('${key}', this.value)">
          ${options.map(([v, l]) => `<option value="${esc(v)}" ${String(this.f[key]) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}
        </select></label>`
    },

    card(a) {
      const [kind, kindLabel, ext] = kindOf(a)
      const selectable = state.bulkEditMode
      const selected = selectable && state.selectedAssets.includes(a.id)
      const img = a.thumbnail_url || (kind === 'image' && /^image\/(png|jpe?g|webp|gif)/.test(a.file_type || '') ? a.file_url : '')
      const lines = Array.from(new Set([a.brand_id, ...(a.brand_ids || [])].filter(Boolean))).map((id) => (state.brands || []).find((b) => b.id === id)).filter(Boolean)
      return `
        <article class="ux-card ${a.status === 'draft' ? 'is-draft' : ''} ${selected ? 'is-selected' : ''}">
          <button type="button" class="ux-card__media" onclick="${selectable ? `toggleAssetSelection(${a.id})` : `openAssetEditModal(${a.id})`}" aria-label="${selectable ? 'Seleccionar' : 'Editar'} ${esc(a.title)}">
            ${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : `<span class="ux-card__icon ux-kind--${kind}"><i class="fas ${KIND_ICON[kind]}"></i></span>`}
            <span class="ux-badges">
              <span class="ux-badge ux-badge--type">${esc(String(ext).toUpperCase())}</span>
              ${a.status === 'draft' ? '<span class="ux-badge ux-badge--draft">Borrador</span>' : ''}
              ${a.visibility === 'private' ? '<span class="ux-badge ux-badge--private"><i class="fas fa-lock"></i> Privado</span>' : ''}
              ${(a.labels || []).map((l) => `<span class="ux-badge" style="background:${esc(l.color)};color:${esc(l.text_color)}">${esc(l.name)}</span>`).join('')}
            </span>
            ${selectable ? `<span class="ux-check ${selected ? 'is-on' : ''}"><i class="fas fa-check"></i></span>` : ''}
          </button>
          <div class="ux-card__body">
            <h3 class="ux-card__title" title="${esc(a.title || a.original_filename)}">${esc(a.title || a.original_filename)}</h3>
            <p class="ux-card__lines">${lines.map((b) => `<span><i style="background:${esc(b.color || '#99a')}"></i>${esc(b.display_name)}</span>`).join('') || '<span class="bc-warn">Sin línea</span>'}</p>
            <p class="ux-card__meta">${esc(kindLabel)} · ${size(a.file_size)} · ${ago(a.created_at)}${a.visibility === 'private' ? '' : ` · <span title="Países">${esc(countriesLabel(a.countries) || 'Sin países')}</span>`}</p>
          </div>
          <div class="ux-card__actions">
            ${has('assets.manage') ? `<button type="button" class="ux-btn" onclick="openAssetEditModal(${a.id})"><i class="fas fa-pen"></i> Editar</button>` : ''}
            <a class="ux-iconbtn" href="${esc(a.file_url)}" download onclick="trackDownload(${a.id})" title="Descargar" aria-label="Descargar"><i class="fas fa-download"></i></a>
            <button type="button" class="ux-iconbtn" onclick="copyAssetLink(${a.id})" title="Copiar enlace" aria-label="Copiar enlace"><i class="fas fa-link"></i></button>
            <a class="ux-iconbtn" href="/catalog-v2?asset=${a.id}" target="_blank" rel="noopener" title="Ver en el catálogo" aria-label="Ver en el catálogo"><i class="fas fa-arrow-up-right-from-square"></i></a>
            ${has('assets.delete') ? `<button type="button" class="ux-iconbtn ux-iconbtn--danger" onclick="handleDeleteAsset(${a.id})" title="Borrar" aria-label="Borrar"><i class="fas fa-trash"></i></button>` : ''}
          </div>
        </article>`
    },

    row(a) {
      const [kind, kindLabel] = kindOf(a)
      const selected = state.bulkEditMode && state.selectedAssets.includes(a.id)
      const mt = (state.materialTypes || []).find((m) => m.id === a.material_type_id)
      return `
        <tr class="${a.status === 'draft' ? 'is-draft' : ''}">
          ${state.bulkEditMode ? `<td><input type="checkbox" ${selected ? 'checked' : ''} onchange="toggleAssetSelection(${a.id})" aria-label="Seleccionar ${esc(a.title)}"></td>` : ''}
          <td><span class="ux-thumb">${a.thumbnail_url ? `<img src="${esc(a.thumbnail_url)}" alt="" loading="lazy">` : `<i class="fas ${KIND_ICON[kind]}"></i>`}</span></td>
          <td><button type="button" class="ux-linklike" onclick="openAssetEditModal(${a.id})">${esc(a.title || a.original_filename)}</button>
            ${a.status === 'draft' ? ' <span class="ux-badge ux-badge--draft">Borrador</span>' : ''}${a.visibility === 'private' ? ' <span class="ux-badge ux-badge--private">Privado</span>' : ''}</td>
          <td>${esc(a.brand_name || '—')}</td>
          <td>${esc(mt?.display_name || '—')}</td>
          <td>${esc(a.visibility === 'private' ? 'Privado' : countriesLabel(a.countries) || '—')}</td>
          <td>${esc(a.language || '—')}</td>
          <td>${esc(kindLabel)} · ${size(a.file_size)}</td>
          <td>${ago(a.created_at)}</td>
          <td class="ux-row-actions">
            <a class="ux-iconbtn" href="${esc(a.file_url)}" download onclick="trackDownload(${a.id})" title="Descargar" aria-label="Descargar"><i class="fas fa-download"></i></a>
            ${has('assets.delete') ? `<button type="button" class="ux-iconbtn ux-iconbtn--danger" onclick="handleDeleteAsset(${a.id})" title="Borrar" aria-label="Borrar"><i class="fas fa-trash"></i></button>` : ''}
          </td>
        </tr>`
    },

    results() {
      const list = this.filtered()
      const shown = list.slice(0, this.limit)
      if (!list.length) {
        return `<div class="ux-emptybox"><i class="fas fa-folder-open"></i><h3>${this.active() ? 'Nada con estos filtros' : 'Todavía no hay materiales'}</h3>
          <p>${this.active() ? 'Prueba otra búsqueda o quita los filtros.' : 'Sube el primero para empezar.'}</p>
          ${this.active() ? '<button class="btn-secondary" onclick="BCAdmin.lib.clear()">Quitar filtros</button>' : ''}</div>`
      }
      const more = list.length > shown.length ? `<div class="ux-more"><button class="btn-secondary" onclick="BCAdmin.lib.limit += 96; BCAdmin.lib.paintResults()">Mostrar más (${list.length - shown.length})</button></div>` : ''
      if (this.view === 'list') {
        return `<div class="bc-table-wrap"><table class="bc-table ux-table">
          <thead><tr>${state.bulkEditMode ? '<th></th>' : ''}<th></th><th>Material</th><th>Línea</th><th>Categoría</th><th>Países</th><th>Idioma</th><th>Archivo</th><th>Subido</th><th></th></tr></thead>
          <tbody>${shown.map((a) => this.row(a)).join('')}</tbody></table></div>${more}`
      }
      return `<div class="ux-grid">${shown.map((a) => this.card(a)).join('')}</div>${more}`
    },

    paintResults() {
      const box = document.getElementById('ux-lib-results')
      if (box) box.innerHTML = this.results()
      const count = document.getElementById('ux-lib-count')
      if (count) count.textContent = this.countText()
    },

    countText() {
      const n = this.filtered().length
      const total = (state.assets || []).length
      return n === total ? `${total} materiales` : `${n} de ${total} materiales`
    },

    render() {
      geoReady()
      const lines = (state.brands || []).filter((b) => b.active !== 0)
      const kinds = [['', 'Todos los tipos'], ['pdf', 'PDF'], ['image', 'Imagen'], ['video', 'Vídeo'], ['zip', 'ZIP'], ['slides', 'Presentación'], ['doc', 'Documento'], ['other', 'Otro']]
      const bulk = state.bulkEditMode
      return `
        <div class="ux-lib">
          <header class="ux-page-head">
            <div>
              <h1 class="page-title">Biblioteca de materiales</h1>
              <p class="page-subtitle" id="ux-lib-count">${this.countText()}</p>
            </div>
            ${has('assets.manage') ? `<div class="ux-head-actions">
              ${bulk ? `
                <button onclick="toggleBulkEditMode()" class="btn-secondary"><i class="fas fa-xmark"></i> Cancelar</button>
                <button onclick="state.selectedAssets = BCAdmin.lib.filtered().map((a) => a.id); render()" class="btn-secondary"><i class="fas fa-check-double"></i> Seleccionar todo</button>
                <button onclick="openBulkEditModal()" class="btn-primary" ${state.selectedAssets.length ? '' : 'disabled'}><i class="fas fa-pen-to-square"></i> Editar ${state.selectedAssets.length}</button>`
              : `
                <button onclick="toggleBulkEditMode()" class="btn-secondary"><i class="fas fa-check-square"></i> Edición múltiple</button>
                <button onclick="BCAdmin.multi.open()" class="btn-secondary"><i class="fas fa-layer-group"></i> Subida múltiple</button>
                <button onclick="openUploadModal()" class="btn-primary"><i class="fas fa-upload"></i> Subir material</button>`}
            </div>` : ''}
          </header>

          <div class="ux-toolbar" role="search">
            <label class="ux-search"><i class="fas fa-magnifying-glass" aria-hidden="true"></i>
              <input type="search" placeholder="Busca por título, archivo, línea o ID…" value="${esc(this.f.q)}" oninput="BCAdmin.lib.set('q', this.value)" aria-label="Buscar materiales">
            </label>
            ${this.select('line', 'Línea', [['', 'Todas las líneas'], ...lines.map((b) => [b.id, b.display_name])])}
            ${this.select('category', 'Categoría', [['', 'Todas las categorías'], ...(state.materialTypes || []).map((m) => [m.id, m.display_name])])}
            ${this.select('kind', 'Tipo', kinds)}
            ${this.select('status', 'Estado', [['', 'Publicados y borradores'], ['published', 'Publicados'], ['draft', 'Borradores']])}
            ${this.select('visibility', 'Visibilidad', [['', 'Todas las visibilidades'], ['public', 'Por países'], ['private', 'Privados']])}
            ${this.select('sort', 'Orden', [['recent', 'Más recientes'], ['oldest', 'Más antiguos'], ['az', 'Nombre (A–Z)'], ['size', 'Más pesados']])}
            <div class="ux-seg" role="group" aria-label="Vista">
              <button type="button" aria-pressed="${this.view !== 'list'}" onclick="BCAdmin.lib.setView('grid')" title="Cuadrícula" aria-label="Cuadrícula"><i class="fas fa-grip"></i></button>
              <button type="button" aria-pressed="${this.view === 'list'}" onclick="BCAdmin.lib.setView('list')" title="Lista" aria-label="Lista"><i class="fas fa-list"></i></button>
            </div>
          </div>

          <div id="ux-lib-results">${this.results()}</div>
        </div>`
    },
  }

  // ============================================================
  // Quick search (⌘K / Ctrl+K)
  // ============================================================
  const PAGES = [
    ['dashboard', 'Inicio', 'fa-house', null],
    ['assets', 'Biblioteca de materiales', 'fa-folder-open', 'assets.manage'],
    ['brands', 'Marcas y líneas', 'fa-tags', 'taxonomy.manage'],
    ['categories', 'Categorías', 'fa-layer-group', 'taxonomy.manage'],
    ['labels', 'Etiquetas', 'fa-bookmark', 'taxonomy.manage'],
    ['geo', 'Regiones y países', 'fa-earth-europe', 'taxonomy.manage'],
    ['quality', 'Calidad del catálogo', 'fa-clipboard-check', 'assets.manage'],
    ['kits', 'Kits', 'fa-box-open', 'assets.manage'],
    ['digest', 'Resumen por email', 'fa-envelope-open-text', 'comms.manage'],
    ['users', 'Usuarios', 'fa-users', 'users.view'],
    ['roles', 'Roles y permisos', 'fa-user-shield', 'roles.manage'],
    ['zone', 'Métricas por zona', 'fa-map-location-dot', 'analytics.view'],
    ['analytics', 'Actividad', 'fa-chart-line', 'analytics.view'],
    ['reports', 'Informes', 'fa-chart-pie', 'analytics.view'],
    ['instructions', 'Guía de uso', 'fa-book-open', null],
  ]
  const Palette = {
    items: [],
    index: 0,
    people: null,
    open() {
      if (!this.people && has('users.view')) axios.get('/api/people').then((r) => (this.people = r.data.people)).catch(() => (this.people = []))
      let el = document.getElementById('ux-palette')
      if (!el) {
        el = document.createElement('div')
        el.id = 'ux-palette'
        document.body.appendChild(el)
      }
      el.innerHTML = `
        <div class="ux-palette__overlay" onclick="BCAdmin.palette.close()"></div>
        <div class="ux-palette" role="dialog" aria-modal="true" aria-label="Búsqueda rápida">
          <label class="ux-palette__search"><i class="fas fa-magnifying-glass" aria-hidden="true"></i>
            <input id="ux-palette-input" type="search" placeholder="Ir a una página, un material o un usuario…" autocomplete="off" aria-controls="ux-palette-list">
            <kbd>Esc</kbd></label>
          <ul class="ux-palette__list" id="ux-palette-list" role="listbox"></ul>
        </div>`
      const input = document.getElementById('ux-palette-input')
      input.addEventListener('input', () => this.search(input.value))
      input.addEventListener('keydown', (e) => this.key(e))
      this.search('')
      input.focus()
    },
    close() {
      const el = document.getElementById('ux-palette')
      if (el) el.innerHTML = ''
    },
    search(raw) {
      const q = norm(raw).trim()
      const pages = PAGES.filter(([, , , p]) => !p || has(p)).filter(([, label]) => !q || norm(label).includes(q))
        .map(([page, label, icon]) => ({ icon, label, hint: 'Página', run: () => navigateTo(page) }))
      const assets = q.length < 2 ? [] : (state.assets || []).filter((a) => norm(`${a.id} ${a.title} ${a.original_filename}`).includes(q)).slice(0, 6)
        .map((a) => ({ icon: KIND_ICON[kindOf(a)[0]], label: a.title || a.original_filename, hint: a.brand_name || 'Material', run: () => openAssetEditModal(a.id) }))
      const people = q.length < 2 ? [] : (this.people || []).filter((p) => norm(`${p.name} ${p.email} ${p.distributor || ''}`).includes(q)).slice(0, 5)
        .map((p) => ({ icon: 'fa-user', label: p.name, hint: p.distributor || p.email, run: () => { navigateTo('users'); setTimeout(() => BCAdmin.people.edit(p.id), 500) } }))
      this.items = [...pages.slice(0, q ? 5 : 15), ...assets, ...people]
      this.index = 0
      this.paint()
    },
    paint() {
      const list = document.getElementById('ux-palette-list')
      if (!list) return
      list.innerHTML = this.items.length
        ? this.items.map((it, i) => `<li role="option" aria-selected="${i === this.index}" class="${i === this.index ? 'is-active' : ''}" onmousemove="BCAdmin.palette.hover(${i})" onclick="BCAdmin.palette.run(${i})"><i class="fas ${it.icon}" aria-hidden="true"></i><span>${esc(it.label)}</span><small>${esc(it.hint)}</small></li>`).join('')
        : '<li class="ux-palette__empty">Sin resultados</li>'
    },
    hover(i) {
      if (i === this.index) return
      this.index = i
      this.paint()
    },
    run(i) {
      const it = this.items[i]
      this.close()
      if (it) it.run()
    },
    key(e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); this.index = Math.min(this.index + 1, this.items.length - 1); this.paint() }
      else if (e.key === 'ArrowUp') { e.preventDefault(); this.index = Math.max(this.index - 1, 0); this.paint() }
      else if (e.key === 'Enter') { e.preventDefault(); this.run(this.index) }
      else if (e.key === 'Escape') { e.preventDefault(); this.close() }
    },
  }
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && state.currentUser) {
      e.preventDefault()
      document.getElementById('ux-palette-input') ? Palette.close() : Palette.open()
    }
  })

  // ============================================================
  // Mobile menu
  // ============================================================
  const Nav = {
    toggle(force) {
      const open = typeof force === 'boolean' ? force : !document.body.classList.contains('ux-nav-open')
      document.body.classList.toggle('ux-nav-open', open)
      document.getElementById('ux-nav-toggle')?.setAttribute('aria-expanded', String(open))
    },
  }
  document.addEventListener('click', (e) => {
    if (document.body.classList.contains('ux-nav-open') && e.target.closest('.ad-sidebar .sidebar-link')) Nav.toggle(false)
  })
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.body.classList.contains('ux-nav-open')) Nav.toggle(false)
  })


  // ============================================================
  // Guía de uso (updated to how the panel works now)
  // ============================================================
  const GUIDE = [
    ['fa-upload', 'Subir materiales', 'assets.manage', [
      '<strong>Uno a uno:</strong> Biblioteca → «Subir material». Rellena título, líneas y categoría, y elige dónde se verá en «Países y visibilidad». La miniatura se genera sola (imágenes, PDF y vídeo).',
      '<strong>Varios a la vez:</strong> «Subida múltiple» y arrastra los archivos. Título, línea, categoría, idioma y país se rellenan a partir del nombre (por ejemplo, «…_Smartker_COFEPRIS_ES.pdf» → Smartker, español, solo México). Revisa lo marcado como «auto» antes de subir.',
      '<strong>Editar:</strong> haz clic en la tarjeta. Desde ahí cambias datos, países, miniatura, archivo y estado (publicado o borrador).',
    ]],
    ['fa-earth-europe', 'Países y materiales privados', 'assets.manage', [
      'Marca una región para incluir todos sus países y despliégala para excluir los que no apliquen (por ejemplo, Europa sin Suiza). «Seleccionar todo» equivale a lo que antes era GLOBAL.',
      'Un distribuidor ve un material si tiene acceso a <strong>alguna de sus líneas</strong> y a <strong>alguno de sus países</strong>.',
      '<strong>Privado:</strong> elige «Privado» y añade los usuarios concretos (por ejemplo, para un congreso). Solo ellos y el equipo interno lo verán.',
    ]],
    ['fa-users', 'Usuarios e invitaciones', 'users.view', [
      'En Usuarios puedes buscar y filtrar por país, región, rol, area manager, idioma, línea y estado.',
      'Al crear un usuario se genera un <strong>enlace de invitación</strong> (un solo uso, 7 días). Cópialo o envíalo por WhatsApp o email: la persona crea su contraseña y entra sin depender de que llegue un correo.',
      'Las contraseñas están cifradas y no se pueden ver. Si alguien la olvida, crea un enlace nuevo con el botón de enlace.',
      '<strong>Ver como:</strong> el botón del ojo abre el catálogo exactamente como lo ve ese usuario, en solo lectura.',
    ]],
    ['fa-user-shield', 'Roles y area managers', 'roles.manage', [
      'En Roles y permisos marcas qué puede hacer cada rol. «Solo sus países» limita usuarios y métricas a los países asignados a esa persona.',
      'Para un <strong>area manager</strong>: en Usuarios, rol «Area manager» y sus países. Verá solo sus distribuidores, sus accesos y sus métricas, sin poder subir ni administrar.',
    ]],
    ['fa-clipboard-check', 'Calidad, kits y novedades', 'assets.manage', [
      '<strong>Calidad del catálogo</strong> lista lo que conviene corregir (sin miniatura, sin categoría, títulos repetidos…) con su botón para editar.',
      '<strong>Kits:</strong> selecciones listas para compartir con un enlace. Se crean en Kits o en el catálogo, seleccionando materiales y «Guardar como kit».',
      '<strong>Resumen por email:</strong> vista previa de las novedades que recibiría cada distribuidor. El envío está desactivado hasta que se apruebe.',
    ]],
    ['fa-chart-line', 'Métricas', 'analytics.view', [
      '<strong>Métricas por zona:</strong> accesos, descargas y materiales más vistos de los distribuidores de un area manager o de toda la organización.',
      '<strong>Actividad e Informes:</strong> el detalle por material, usuario, región y país, con exportación a Excel.',
    ]],
    ['fa-keyboard', 'Atajos', null, [
      '<kbd>' + MOD + ' K</kbd> abre la búsqueda rápida: páginas, materiales y usuarios.',
      'Si algo no se actualiza, recarga la página forzando: <kbd>Ctrl</kbd>+<kbd>F5</kbd> en Windows o <kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>R</kbd> en Mac.',
    ]],
  ]
  const Guide = {
    render() {
      const sections = GUIDE.filter(([, , , p]) => !p || has(p))
      return `
        <div class="ux-guide">
          <header class="ux-page-head"><div>
            <h1 class="page-title">Guía de uso</h1>
            <p class="page-subtitle">Cómo hacer cada cosa en el panel. Pulsa una sección para abrirla.</p>
          </div></header>
          ${sections.map(([icon, title, , items], i) => `
            <details class="ux-guide__item" ${i === 0 ? 'open' : ''}>
              <summary><i class="fas ${icon}" aria-hidden="true"></i><span>${title}</span><i class="fas fa-chevron-down ux-guide__chev" aria-hidden="true"></i></summary>
              <ul>${items.map((t) => `<li>${t}</li>`).join('')}</ul>
            </details>`).join('')}
        </div>`
    },
  }

  // ============================================================
  // Wiring
  // ============================================================
  const base = window.BCAdmin || {}
  const baseRender = base.renderPage ? base.renderPage.bind(base) : () => ''
  const baseAfter = base.afterRender ? base.afterRender.bind(base) : () => {}
  const baseNavigate = base.onNavigate ? base.onNavigate.bind(base) : () => {}
  Object.assign(base, {
    home: Home,
    lib: Lib,
    palette: Palette,
    nav: Nav,
    renderPage(page) {
      if (page === 'dashboard') return Home.render()
      if (page === 'assets') return Lib.render()
      if (page === 'instructions') return Guide.render()
      return baseRender(page)
    },
    onNavigate(page) {
      baseNavigate(page)
      if (page === 'dashboard') Home.data = null
      document.body.classList.remove('ux-nav-open')
      window.scrollTo({ top: 0 })
    },
    afterRender() {
      baseAfter()
      document.body.dataset.page = state.currentPage || ''
    },
  })
  window.BCAdmin = base
})()
