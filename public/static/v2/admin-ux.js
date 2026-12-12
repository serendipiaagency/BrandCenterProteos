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
  // Lets shared widgets (country picker) ask what the signed-in user can do.
  window.BC_PERMS = perms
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

          ${!this.data ? `<div class="ux-home__grid" aria-busy="true" aria-label="Cargando">${'<section class="ux-panel ux-skel-panel"><span class="ux-skel ux-skel--title"></span><span class="ux-skel"></span><span class="ux-skel"></span><span class="ux-skel ux-skel--short"></span></section>'.repeat(3)}</div>` : ''}
          <div class="ux-home__grid" ${!this.data ? 'hidden' : ''}>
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

            ${d.zone ? this.zonePanel(d.zone) : ''}

            ${d.zone ? `
              <section class="ux-panel">
                <h2 class="ux-panel__title"><i class="fas fa-arrow-trend-up" aria-hidden="true"></i> Lo más descargado (30 días)</h2>
                ${top.length ? `<ol class="ux-rank">${top.slice(0, 6).map((t) => `<li><span>${esc(t.title || '#' + t.asset_id)}</span><strong>${t.n}</strong></li>`).join('')}</ol>` : '<p class="ux-empty">Sin descargas en este periodo.</p>'}
              </section>` : ''}
          </div>
        </div>`
    },
  }

  // "Tu zona de un vistazo": something to DO, not just numbers.
  Home.zonePanel = function (zone) {
    const asleep = zone.asleep || []
    const unseen = zone.unseen || []
    const scoped = !!(zone.zone && zone.zone.length)
    const canInvite = has('users.manage')
    const canViewAs = has('users.view_as')
    const who = (p) => `${esc(p.name)}${p.distributor ? ` <small>· ${esc(p.distributor)}</small>` : ''}`
    return `
      <section class="ux-panel ux-panel--zone">
        <h2 class="ux-panel__title"><i class="fas fa-map-location-dot" aria-hidden="true"></i> ${scoped ? 'Tu zona de un vistazo' : 'Distribuidores de un vistazo'}</h2>
        <h3 class="ux-panel__sub">${asleep.length ? `${asleep.length} ${asleep.length === 1 ? 'distribuidor no ha entrado' : 'distribuidores no han entrado'} en 30 días` : 'Todos han entrado en los últimos 30 días'}</h3>
        ${asleep.length ? `<ul class="ux-list ux-list--people">${asleep.slice(0, Home.showAllAsleep ? asleep.length : 6).map((p) => `
          <li><span class="ux-list__text"><strong>${who(p)}</strong><small>${p.never ? 'Nunca ha entrado' : `Último acceso ${ago(p.last_login)}`}</small></span>
            <span class="ux-list__acts">
              ${canInvite ? `<button type="button" class="ux-iconbtn" onclick="BCAdmin.people.invite(${p.id})" title="Enlace de invitación" aria-label="Enlace de invitación para ${esc(p.name)}"><i class="fas fa-link"></i></button>` : ''}
              ${canViewAs ? `<button type="button" class="ux-iconbtn" onclick="BCAdmin.people.viewAs(${p.id})" title="Ver como este usuario" aria-label="Ver como ${esc(p.name)}"><i class="fas fa-eye"></i></button>` : ''}
              <a class="ux-iconbtn" href="mailto:${esc(p.email)}" title="Escribir" aria-label="Escribir a ${esc(p.name)}"><i class="fas fa-envelope"></i></a>
            </span></li>`).join('')}</ul>
          ${asleep.length > 6 ? `<button type="button" class="ux-more-link" aria-expanded="${!!Home.showAllAsleep}" onclick="BCAdmin.home.showAllAsleep = !BCAdmin.home.showAllAsleep; render()">${Home.showAllAsleep ? 'Ver menos' : `Ver los ${asleep.length}`} <i class="fas fa-chevron-${Home.showAllAsleep ? 'up' : 'down'}" aria-hidden="true"></i></button>` : ''}` : ''}
        <h3 class="ux-panel__sub">${unseen.length ? `${unseen.length} ${unseen.length === 1 ? 'material nuevo que nadie ha descargado' : 'materiales nuevos que nadie ha descargado'}` : 'Los materiales nuevos ya se están descargando'}</h3>
        ${unseen.length ? `<ul class="ux-list ux-list--assets">${unseen.slice(0, 5).map((a) => `
          <li><a href="/catalog-v2?asset=${a.id}" target="_blank" rel="noopener">
            <span class="ux-thumb">${a.thumbnail_url ? `<img src="${esc(a.thumbnail_url)}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('i'), { className: 'fas fa-file' }))">` : '<i class="fas fa-file"></i>'}</span>
            <span class="ux-list__text"><strong>${esc(a.title)}</strong><small>Subido ${ago(a.created_at)} · ${scoped ? 'cuéntaselo a tus distribuidores' : 'nadie lo ha descargado todavía'}</small></span>
          </a></li>`).join('')}</ul>` : ''}
      </section>`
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
        if (f.category && !(a.material_type_ids || [a.material_type_id]).map(String).includes(f.category)) return false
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
            ${img ? `<img src="${esc(img)}" alt="" loading="lazy" decoding="async" onload="this.classList.add('is-loaded')" onerror="this.classList.add('is-loaded')">` : `<span class="ux-card__icon ux-kind--${kind}"><i class="fas ${KIND_ICON[kind]}"></i></span>`}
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
      const mts = (a.material_type_ids || [a.material_type_id]).map((id) => (state.materialTypes || []).find((m) => m.id === id)).filter(Boolean)
      return `
        <tr class="${a.status === 'draft' ? 'is-draft' : ''}">
          ${state.bulkEditMode ? `<td><input type="checkbox" ${selected ? 'checked' : ''} onchange="toggleAssetSelection(${a.id})" aria-label="Seleccionar ${esc(a.title)}"></td>` : ''}
          <td><span class="ux-thumb">${a.thumbnail_url ? `<img src="${esc(a.thumbnail_url)}" alt="" loading="lazy">` : `<i class="fas ${KIND_ICON[kind]}"></i>`}</span></td>
          <td><button type="button" class="ux-linklike" onclick="openAssetEditModal(${a.id})">${esc(a.title || a.original_filename)}</button>
            ${a.status === 'draft' ? ' <span class="ux-badge ux-badge--draft">Borrador</span>' : ''}${a.visibility === 'private' ? ' <span class="ux-badge ux-badge--private">Privado</span>' : ''}</td>
          <td>${esc(a.brand_name || '—')}</td>
          <td>${esc(mts.map((m) => m.display_name).join(', ') || '—')}</td>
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
      if (!state.assetsLoaded && !(state.assets || []).length) {
        const card = '<article class="ux-card ux-card--skel" aria-hidden="true"><span class="ux-skel ux-skel--media"></span><div class="ux-card__body"><span class="ux-skel"></span><span class="ux-skel ux-skel--short"></span></div></article>'
        return `<div class="ux-grid" aria-busy="true" aria-label="Cargando materiales">${card.repeat(8)}</div>`
      }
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
                <button onclick="BCAdmin.bulk.open()" class="btn-primary" ${state.selectedAssets.length ? '' : 'disabled'}><i class="fas fa-pen-to-square"></i> Editar ${state.selectedAssets.length}</button>`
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
  // Edición en lote (line, category, language, status, countries, labels)
  // with "Deshacer" instead of "¿Seguro?".
  // ============================================================
  const LANGS = [['ESP', 'Español'], ['ENG', 'Inglés'], ['POR', 'Portugués'], ['FRA', 'Francés'], ['DEU', 'Alemán'], ['ITA', 'Italiano'], ['MUL', 'Sin idioma (vale para todos)']]
  const Bulk = {
    ids: [],
    focus: '',
    picker: null,
    host() {
      let el = document.getElementById('ux-bulk-overlay')
      if (!el) {
        el = document.createElement('div')
        el.id = 'ux-bulk-overlay'
        document.body.appendChild(el)
      }
      return el
    },
    open(ids, focus) {
      this.ids = (ids || state.selectedAssets || []).slice()
      this.focus = focus || ''
      if (!this.ids.length) return showNotification('Elige al menos un material', 'error')
      const n = this.ids.length
      const lines = (state.brands || []).filter((b) => b.active !== 0)
      const mode = (key, label) => `
        <select class="form-input ux-bulk__mode" id="bk-${key}-mode" aria-label="${label}: qué hacer" onchange="BCAdmin.bulk.sync()">
          <option value="">No cambiar</option>
          <option value="add">Añadir</option>
          <option value="remove">Quitar</option>
          <option value="set">Sustituir por</option>
        </select>`
      const field = (key, title, icon, body) => `
        <fieldset class="ux-bulk__field ${this.focus === key ? 'is-focus' : ''}" data-field="${key}">
          <legend><i class="fas ${icon}" aria-hidden="true"></i> ${title}</legend>${body}
        </fieldset>`
      this.host().innerHTML = `
        <div class="modal-overlay" onclick="BCAdmin.bulk.close()">
          <div class="modal-content ux-bulk" onclick="event.stopPropagation()" role="dialog" aria-modal="true" aria-labelledby="ux-bulk-title" onkeydown="if(event.key==='Escape')BCAdmin.bulk.close()">
            <div class="modal-header">
              <h3 class="modal-title" id="ux-bulk-title">Editar ${n} ${n === 1 ? 'material' : 'materiales'}</h3>
              <button class="modal-close" onclick="BCAdmin.bulk.close()" aria-label="Cerrar"><i class="fas fa-times"></i></button>
            </div>
            <div class="modal-body">
              <p class="ux-bulk__intro">Solo cambia lo que toques. Al guardar tendrás unos segundos para <strong>deshacer</strong>.</p>
              ${field('brands', 'Línea de producto', 'fa-tags', `${mode('brands', 'Línea')}
                <div class="bc-checks-grid ux-bulk__opts" id="bk-brands-opts" onchange="BCAdmin.bulk.sync()">${lines.map((b) => `<label><input type="checkbox" class="bk-brand" value="${b.id}"> ${esc(b.display_name)}</label>`).join('')}</div>`)}
              ${field('categories', 'Categorías', 'fa-layer-group', `${mode('categories', 'Categorías')}
                <div class="bc-checks-grid ux-bulk__opts" id="bk-categories-opts" onchange="BCAdmin.bulk.sync()">${(state.materialTypes || []).map((m) => `<label><input type="checkbox" class="bk-cat" value="${m.id}"> ${esc(m.display_name)}</label>`).join('')}</div>`)}
              <div class="ux-bulk__row ux-bulk__row--2">
                ${field('language', 'Idioma', 'fa-language', `<select class="form-input" id="bk-language" onchange="BCAdmin.bulk.sync()"><option value="">No cambiar</option>${LANGS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>`)}
                ${field('status', 'Estado', 'fa-eye', `<select class="form-input" id="bk-status" onchange="BCAdmin.bulk.sync()"><option value="">No cambiar</option><option value="published">Publicado</option><option value="draft">Borrador (oculto)</option></select>`)}
              </div>
              ${field('countries', 'Países', 'fa-earth-europe', `${mode('countries', 'Países')}<div class="ux-bulk__opts" id="bk-countries-opts"><div id="bk-countries"></div></div>`)}
              ${(state.labels || []).length ? field('labels', 'Etiquetas', 'fa-bookmark', `${mode('labels', 'Etiquetas')}
                <div class="bc-checks-grid ux-bulk__opts" id="bk-labels-opts" onchange="BCAdmin.bulk.sync()">${state.labels.map((l) => `<label><input type="checkbox" class="bk-label" value="${l.id}"> <span class="ux-badge" style="background:${esc(l.color)};color:${esc(l.text_color)}">${esc(l.name)}</span></label>`).join('')}</div>`) : ''}
              <p class="bc-form-error" id="bk-error" role="alert" hidden></p>
            </div>
            <div class="modal-footer">
              <span class="ux-bulk__summary" id="bk-summary" aria-live="polite"></span>
              <button class="btn-secondary" onclick="BCAdmin.bulk.close()">Cancelar</button>
              <button class="btn-primary" id="bk-save" onclick="BCAdmin.bulk.save()" disabled><i class="fas fa-check"></i> Aplicar</button>
            </div>
          </div>
        </div>`
      this.picker = null
      if (window.BCCountryPicker) this.picker = BCCountryPicker.mount(document.getElementById('bk-countries'), { value: [], onChange: () => this.sync() })
      const preset = { brands: 'add', countries: 'add', labels: 'add', categories: 'add' }[this.focus]
      if (preset) document.getElementById(`bk-${this.focus}-mode`).value = preset
      this.sync()
      const first = this.host().querySelector(this.focus ? `[data-field="${this.focus}"] select` : 'select')
      first?.focus()
    },
    close() {
      this.host().innerHTML = ''
      this.picker = null
    },
    val(id) {
      return document.getElementById(id)?.value || ''
    },
    changes() {
      const ch = {}
      const desc = []
      const checked = (cls) => Array.from(document.querySelectorAll(`.${cls}:checked`)).map((c) => Number(c.value))
      const verb = { add: 'añadir', remove: 'quitar', set: 'sustituir' }
      const list = (key, values, noun) => {
        const sel = document.getElementById(`bk-${key}-mode`)
        // Ticking something without choosing what to do means "add it".
        if (sel && !sel.value && values.length) sel.value = 'add'
        const m = this.val(`bk-${key}-mode`)
        document.getElementById(`bk-${key}-opts`)?.classList.toggle('is-off', !m)
        if (!m || !values.length) return
        ch[key] = { mode: m, values }
        desc.push(`${verb[m]} ${values.length} ${noun}`)
      }
      list('brands', checked('bk-brand'), 'línea(s)')
      list('categories', checked('bk-cat'), 'categoría(s)')
      if (this.val('bk-language')) {
        ch.language = this.val('bk-language')
        desc.push('idioma')
      }
      if (this.val('bk-status')) {
        ch.status = this.val('bk-status')
        desc.push(ch.status === 'draft' ? 'pasar a borrador' : 'publicar')
      }
      list('countries', this.picker ? this.picker.get() : [], 'país(es)')
      if (document.getElementById('bk-labels-mode')) list('labels', checked('bk-label'), 'etiqueta(s)')
      return { ch, desc }
    },
    sync() {
      const { desc } = this.changes()
      const save = document.getElementById('bk-save')
      if (save) save.disabled = !desc.length
      const sum = document.getElementById('bk-summary')
      if (sum) sum.textContent = desc.length ? `Vas a ${desc.join(', ')}.` : 'Nada que cambiar todavía.'
    },
    async save() {
      const { ch, desc } = this.changes()
      if (!desc.length) return
      const btn = document.getElementById('bk-save')
      btn.disabled = true
      btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Aplicando…'
      try {
        const res = await axios.post('/api/assets/bulk-update', { asset_ids: this.ids, changes: ch })
        const undo = res.data.undo
        const n = res.data.updated
        this.close()
        if (state.bulkEditMode) toggleBulkEditMode()
        await loadAssets()
        showUndoToast(`${n} ${n === 1 ? 'material actualizado' : 'materiales actualizados'}`, async () => {
          await axios.post('/api/assets/bulk-restore', { undo })
          await loadAssets()
          showNotification('Cambios deshechos')
        })
        if (state.currentPage === 'quality' && window.BCAdmin?.quality) {
          BCAdmin.quality.data = null
          render()
        }
      } catch (err) {
        const box = document.getElementById('bk-error')
        if (box) {
          box.textContent = err?.response?.data?.error || 'No se pudo aplicar. Prueba de nuevo.'
          box.hidden = false
        }
        btn.disabled = false
        btn.innerHTML = '<i class="fas fa-check"></i> Aplicar'
      }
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
    opened: new Set(JSON.parse(store.get('bc_admin_nav_open', '[]') || '[]')),
    isOpen(key) {
      return this.opened.has(key)
    },
    // Opens/closes one menu group without redrawing the page.
    group(key, button) {
      const section = button.closest('.ux-navgroup')
      const open = !section.classList.contains('is-open')
      section.classList.toggle('is-open', open)
      button.setAttribute('aria-expanded', String(open))
      section.querySelector('.sidebar-menu').hidden = !open
      open ? this.opened.add(key) : this.opened.delete(key)
      store.set('bc_admin_nav_open', JSON.stringify([...this.opened]))
    },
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
      const sections = GUIDE.filter(([, , p]) => !p || has(p))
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
  // Marcas y líneas · Categorías · Etiquetas
  // ============================================================
  // Counts come from the library list (state.assets: every material,
  // drafts included); distributor counts from /api/people when allowed.
  const usage = () => {
    const lines = new Map()
    const types = new Map()
    const labels = new Map()
    for (const a of state.assets || []) {
      new Set([a.brand_id, ...(a.brand_ids || [])].filter(Boolean)).forEach((id) => lines.set(id, (lines.get(id) || 0) + 1))
      if (a.material_type_id) types.set(a.material_type_id, (types.get(a.material_type_id) || 0) + 1)
      ;(a.labels || []).forEach((l) => labels.set(l.id, (labels.get(l.id) || 0) + 1))
    }
    return { lines, types, labels }
  }
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`
  const LABEL_PRESETS = [['#10b981', '#ffffff'], ['#3b82f6', '#ffffff'], ['#f59e0b', '#1a202c'], ['#ef4444', '#ffffff'], ['#8b5cf6', '#ffffff'], ['#002f57', '#ffffff'], ['#1a202c', '#ffffff'], ['#e2e8f0', '#1a202c']]

  const Tax = {
    q: { brands: '', categories: '', labels: '' },
    people: null,
    loadPeople() {
      if (this.people || this._loadingPeople || !has('users.view')) return
      this._loadingPeople = true
      axios.get('/api/people').then((r) => {
        this.people = r.data.people.filter((p) => p.active)
        if (['brands'].includes(state.currentPage)) render()
      }).catch(() => (this.people = []))
    },
    search(kind, value) {
      this.q[kind] = value
      const box = document.getElementById(`ux-tax-${kind}`)
      if (box) box.innerHTML = this[`${kind}Items`]()
    },
    head(title, subtitle, kind, button) {
      return `
        <header class="ux-page-head">
          <div><h1 class="page-title">${title}</h1><p class="page-subtitle">${subtitle}</p></div>
          <div class="ux-head-actions">${button}</div>
        </header>
        <div class="ux-toolbar ux-toolbar--slim" role="search">
          <label class="ux-search"><i class="fas fa-magnifying-glass" aria-hidden="true"></i>
            <input type="search" placeholder="Buscar…" value="${esc(this.q[kind])}" oninput="BCAdmin.tax.search('${kind}', this.value)" aria-label="Buscar"></label>
        </div>`
    },
    showLine(id) {
      Lib.f = { q: '', line: String(id), category: '', kind: '', status: '', visibility: '', sort: 'recent' }
      navigateTo('assets')
    },
    showCategory(id) {
      Lib.f = { q: '', line: '', category: String(id), kind: '', status: '', visibility: '', sort: 'recent' }
      navigateTo('assets')
    },

    // ---------- Marcas y líneas ----------
    brandsItems() {
      const { lines } = usage()
      const q = norm(this.q.brands).trim()
      const people = this.people
      const list = (state.brands || [])
        .filter((b) => !q || norm(`${b.display_name} ${b.name} ${b.description || ''}`).includes(q))
        .sort((a, b) => (lines.get(b.id) || 0) - (lines.get(a.id) || 0) || String(a.display_name).localeCompare(String(b.display_name), 'es'))
      if (!list.length) return '<div class="ux-emptybox"><i class="fas fa-tags"></i><h3>Ninguna línea con esa búsqueda</h3></div>'
      return list.map((b) => {
        const n = lines.get(b.id) || 0
        const d = people ? people.filter((p) => (p.brands_access || []).includes(b.id) && ['distributor', 'agency'].includes(p.role)).length : null
        const json = JSON.stringify(b).replace(/'/g, '&#39;').replace(/"/g, '&quot;')
        return `
          <article class="ux-tile">
            <div class="ux-tile__band" style="--c:${esc(b.color || '#99a3b3')}">
              ${b.logo_url ? `<img src="${esc(b.logo_url)}" alt="" loading="lazy">` : `<span class="ux-tile__mono">${esc(String(b.display_name || b.name).replace(/[^A-Za-zÀ-ÿ0-9 ]/g, '').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase())}</span>`}
            </div>
            <div class="ux-tile__body">
              <h3 class="ux-tile__title">${esc(b.display_name)}</h3>
              <p class="ux-tile__code" title="Identificador interno">${esc(b.name)}</p>
              ${b.description && b.description !== 'N/A' ? `<p class="ux-tile__desc">${esc(b.description)}</p>` : ''}
              <p class="ux-tile__stats">
                <button type="button" class="ux-linklike" onclick="BCAdmin.tax.showLine(${b.id})" ${n ? '' : 'disabled'}>${plural(n, 'material', 'materiales')}</button>
                ${d === null ? '' : `<span>${plural(d, 'distribuidor', 'distribuidores')}</span>`}
              </p>
            </div>
            <div class="ux-tile__actions">
              <button type="button" class="ux-btn" onclick='openBrandModal(${json})'><i class="fas fa-pen"></i> Editar</button>
              <button type="button" class="ux-iconbtn" onclick="copyBrandLink('${esc(b.name)}')" title="Copiar el enlace a esta línea en el catálogo" aria-label="Copiar enlace"><i class="fas fa-link"></i></button>
              <a class="ux-iconbtn" href="/brand-v2/${encodeURIComponent(b.name)}" target="_blank" rel="noopener" title="Ver en el catálogo" aria-label="Ver en el catálogo"><i class="fas fa-arrow-up-right-from-square"></i></a>
              <button type="button" class="ux-iconbtn ux-iconbtn--danger" onclick="BCAdmin.tax.deleteBrand(${b.id}, ${n})" title="Borrar" aria-label="Borrar ${esc(b.display_name)}"><i class="fas fa-trash"></i></button>
            </div>
          </article>`
      }).join('')
    },
    deleteBrand(id, n) {
      if (n && !confirm(`Esta línea tiene ${plural(n, 'material', 'materiales')}. Si la borras, dejarán de verse para quien solo tenga esta línea. ¿Seguir?`)) return
      handleDeleteBrand(id)
    },
    brands() {
      this.loadPeople()
      const count = (state.brands || []).length
      return `
        <div class="ux-tax">
          ${this.head('Marcas y líneas', `${plural(count, 'línea de producto', 'líneas de producto')}. Un distribuidor ve los materiales de las líneas que tiene asignadas.`, 'brands',
            '<button onclick="openBrandModal()" class="btn-primary"><i class="fas fa-plus"></i> Nueva línea</button>')}
          <div class="ux-tiles" id="ux-tax-brands">${this.brandsItems()}</div>
        </div>`
    },

    // ---------- Categorías ----------
    categoriesItems() {
      const { types } = usage()
      const q = norm(this.q.categories).trim()
      const list = [...(state.materialTypes || [])].sort((a, b) => (a.sort_order || 999) - (b.sort_order || 999))
      const shown = list.filter((t) => !q || norm(`${t.display_name} ${t.display_name_es} ${t.description || ''}`).includes(q))
      if (!shown.length) return '<div class="ux-emptybox"><i class="fas fa-layer-group"></i><h3>Ninguna categoría con esa búsqueda</h3></div>'
      return shown.map((t) => {
        const i = list.indexOf(t)
        const n = types.get(t.id) || 0
        const json = JSON.stringify(t).replace(/'/g, '&#39;').replace(/"/g, '&quot;')
        return `
          <li class="ux-cat">
            <span class="ux-cat__icon"><i class="fas ${esc(t.icon || 'fa-folder')}" aria-hidden="true"></i></span>
            <div class="ux-cat__text">
              <strong>${esc(t.display_name_es || t.display_name)}</strong>
              <small>${esc(t.display_name)}${t.description && t.description !== 'N/A' ? ` · ${esc(t.description)}` : ''}</small>
            </div>
            <button type="button" class="ux-linklike ux-cat__count" onclick="BCAdmin.tax.showCategory(${t.id})" ${n ? '' : 'disabled'}>${plural(n, 'material', 'materiales')}</button>
            ${q ? '' : `<span class="ux-cat__order">
              <button type="button" class="ux-iconbtn" onclick="BCAdmin.tax.move(${t.id}, -1)" ${i === 0 ? 'disabled' : ''} title="Subir" aria-label="Subir ${esc(t.display_name_es || t.display_name)}"><i class="fas fa-arrow-up"></i></button>
              <button type="button" class="ux-iconbtn" onclick="BCAdmin.tax.move(${t.id}, 1)" ${i === list.length - 1 ? 'disabled' : ''} title="Bajar" aria-label="Bajar ${esc(t.display_name_es || t.display_name)}"><i class="fas fa-arrow-down"></i></button>
            </span>`}
            <button type="button" class="ux-iconbtn" onclick='openMaterialTypeModal(${json})' title="Editar" aria-label="Editar ${esc(t.display_name_es || t.display_name)}"><i class="fas fa-pen"></i></button>
            <button type="button" class="ux-iconbtn ux-iconbtn--danger" onclick="BCAdmin.tax.deleteCategory(${t.id}, ${n})" title="Borrar" aria-label="Borrar ${esc(t.display_name_es || t.display_name)}"><i class="fas fa-trash"></i></button>
          </li>`
      }).join('')
    },
    async move(id, dir) {
      const list = [...state.materialTypes].sort((a, b) => (a.sort_order || 999) - (b.sort_order || 999))
      const i = list.findIndex((t) => t.id === id)
      const j = i + dir
      if (j < 0 || j >= list.length) return
      // Renumber everything so equal or missing positions can't get stuck.
      ;[list[i], list[j]] = [list[j], list[i]]
      const changed = list.map((t, k) => ({ t, order: k + 1 })).filter(({ t, order }) => t.sort_order !== order)
      try {
        await Promise.all(changed.map(({ t, order }) => axios.put(`/api/material-types/${t.id}`, {
          display_name_en: t.display_name, display_name_es: t.display_name_es, description: t.description, icon: t.icon, sort_order: order,
        })))
        changed.forEach(({ t, order }) => (t.sort_order = order))
        render()
      } catch (err) {
        showNotification('No se pudo cambiar el orden', 'error')
      }
    },
    deleteCategory(id, n) {
      if (n && !confirm(`Esta categoría tiene ${plural(n, 'material', 'materiales')}, que se quedarán sin categoría. ¿Seguir?`)) return
      handleDeleteMaterialType(id)
    },
    categories() {
      const count = (state.materialTypes || []).length
      return `
        <div class="ux-tax">
          ${this.head('Categorías', `${plural(count, 'categoría', 'categorías')}. El orden de esta lista es el del filtro del catálogo.`, 'categories',
            '<button onclick="openMaterialTypeModal()" class="btn-primary"><i class="fas fa-plus"></i> Nueva categoría</button>')}
          <ul class="ux-cats" id="ux-tax-categories">${this.categoriesItems()}</ul>
        </div>`
    },

    // ---------- Etiquetas ----------
    labelsItems() {
      const { labels } = usage()
      const q = norm(this.q.labels).trim()
      const list = (state.labels || []).filter((l) => !q || norm(l.name).includes(q))
      if (!list.length) return `<div class="ux-emptybox"><i class="fas fa-bookmark"></i><h3>${q ? 'Ninguna etiqueta con esa búsqueda' : 'Todavía no hay etiquetas'}</h3><p>Sirven para destacar materiales en el catálogo: «Nuevo», «Actualizado», «Oferta»…</p></div>`
      return list.map((l) => {
        const n = labels.get(l.id) || 0
        const json = JSON.stringify(l).replace(/'/g, '&#39;').replace(/"/g, '&quot;')
        return `
          <article class="ux-labelcard">
            <span class="ux-labelchip" style="background:${esc(l.color)};color:${esc(l.text_color)}">${esc(l.name)}</span>
            <span class="ux-labelcard__count">${plural(n, 'material', 'materiales')}</span>
            <span class="ux-labelcard__actions">
              <button type="button" class="ux-iconbtn" onclick='openLabelModal(${json})' title="Editar" aria-label="Editar ${esc(l.name)}"><i class="fas fa-pen"></i></button>
              <button type="button" class="ux-iconbtn ux-iconbtn--danger" onclick='handleDeleteLabel(${l.id}, ${JSON.stringify(l.name).replace(/'/g, '&#39;').replace(/"/g, '&quot;')})' title="Borrar" aria-label="Borrar ${esc(l.name)}"><i class="fas fa-trash"></i></button>
            </span>
          </article>`
      }).join('')
    },
    labelEditor() {
      if (typeof labelModal === 'undefined' || labelModal === null) return ''
      const m = labelModal
      const color = m.color || '#3b82f6'
      const text = m.text_color || '#ffffff'
      return `
        <div class="modal-overlay" onclick="closeLabelModal()">
          <div class="modal-content" style="max-width:480px" onclick="event.stopPropagation()" role="dialog" aria-modal="true" aria-labelledby="ux-label-title">
            <div class="modal-header">
              <h3 class="modal-title" id="ux-label-title">${m.id ? 'Editar etiqueta' : 'Nueva etiqueta'}</h3>
              <button class="modal-close" onclick="closeLabelModal()" aria-label="Cerrar"><i class="fas fa-times"></i></button>
            </div>
            <form onsubmit="handleSaveLabel(event)" class="modal-body ux-labelform">
              <div class="ux-labelform__preview"><span id="label-preview" class="ux-labelchip" style="background:${esc(color)};color:${esc(text)}">${esc(m.name || 'Vista previa')}</span></div>
              <label class="ea-field-like">Nombre
                <input id="label-name" class="form-input" value="${esc(m.name || '')}" placeholder="Nuevo, Actualizado, Oferta…" maxlength="30" required
                  oninput="document.getElementById('label-preview').textContent = this.value || 'Vista previa'"></label>
              <div class="ux-labelform__presets" role="group" aria-label="Colores sugeridos">
                ${LABEL_PRESETS.map(([bg, fg]) => `<button type="button" style="background:${bg};color:${fg}" aria-label="Color ${bg}"
                  onclick="BCAdmin.tax.setLabelColors('${bg}', '${fg}')">Aa</button>`).join('')}
              </div>
              <div class="ux-labelform__colors">
                <label>Fondo <input id="label-color" type="color" value="${esc(color)}" oninput="BCAdmin.tax.setLabelColors(this.value, null)"><code id="label-color-hex">${esc(color)}</code></label>
                <label>Texto <input id="label-text-color" type="color" value="${esc(text)}" oninput="BCAdmin.tax.setLabelColors(null, this.value)"><code id="label-text-hex">${esc(text)}</code></label>
              </div>
              <div class="modal-footer">
                <button type="button" class="btn-secondary" onclick="closeLabelModal()">Cancelar</button>
                <button type="submit" class="btn-primary"><i class="fas fa-floppy-disk"></i> Guardar</button>
              </div>
            </form>
          </div>
        </div>`
    },
    setLabelColors(bg, fg) {
      const preview = document.getElementById('label-preview')
      if (bg) {
        document.getElementById('label-color').value = bg
        document.getElementById('label-color-hex').textContent = bg
        preview.style.background = bg
      }
      if (fg) {
        document.getElementById('label-text-color').value = fg
        document.getElementById('label-text-hex').textContent = fg
        preview.style.color = fg
      }
    },
    labels() {
      const count = (state.labels || []).length
      return `
        <div class="ux-tax">
          ${this.head('Etiquetas', `${plural(count, 'etiqueta', 'etiquetas')}. Se muestran sobre la imagen del material en el catálogo.`, 'labels',
            '<button onclick="openLabelModal()" class="btn-primary"><i class="fas fa-plus"></i> Nueva etiqueta</button>')}
          <div class="ux-labelgrid" id="ux-tax-labels">${this.labelsItems()}</div>
        </div>
        ${this.labelEditor()}`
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
    bulk: Bulk,
    tax: Tax,
    palette: Palette,
    nav: Nav,
    renderPage(page) {
      if (page === 'dashboard') return Home.render()
      if (page === 'assets') return Lib.render()
      if (page === 'instructions') return Guide.render()
      if (page === 'brands') return Tax.brands()
      if (page === 'categories') return Tax.categories()
      if (page === 'labels') return Tax.labels()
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
