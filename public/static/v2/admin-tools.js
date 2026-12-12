// Brand Center v2 — admin tools layered on top of /static/app.js:
//   1. Automatic thumbnails (images, PDF first page, video frame), generated
//      in the browser and saved through POST /api/assets/:id/thumbnail.
//   2. Multi-upload with drag & drop and fields detected from the filename.
//   3. "Calidad del catálogo" page (GET /api/admin/catalog-quality), with a
//      one-click backfill of missing thumbnails.
//   4. "Kits" page (curated selections shareable by link).
//   5. "Resumen por email" page: preview of the new-materials digest. It
//      never sends anything.
// Uses app.js globals: state, api, render, axios, adEscape, showNotification,
// showLoading, hideLoading, navigateTo.

;(function () {
  'use strict'

  const esc = (v) => (typeof adEscape === 'function' ? adEscape(v) : String(v == null ? '' : v))
  const notify = (msg, type = 'success') => (typeof showNotification === 'function' ? showNotification(msg, type) : console.log(msg))
  const fmtSize = (bytes) => {
    const n = Number(bytes) || 0
    if (n >= 1024 ** 3) return (n / 1024 ** 3).toFixed(1) + ' GB'
    if (n >= 1024 ** 2) return (n / 1024 ** 2).toFixed(1) + ' MB'
    if (n >= 1024) return Math.round(n / 1024) + ' KB'
    return n + ' B'
  }
  const extOf = (name) => (String(name || '').match(/\.([a-z0-9]{1,5})$/i) || [])[1]?.toLowerCase() || ''
  const isStaffUser = () => ['admin', 'marketing'].includes(state.currentUser?.role)
  const isAdminUser = () => state.currentUser?.role === 'admin'

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) return resolve()
      const s = document.createElement('script')
      s.src = src
      s.onload = resolve
      s.onerror = () => reject(new Error('No se pudo cargar ' + src))
      document.head.appendChild(s)
    })
  }

  // ============================================================
  // 1. Thumbnails
  // ============================================================
  const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js'
  const PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'
  const THUMB_WIDTH = 800
  const THUMB_MAX_BYTES = 480 * 1024 // server limit is 500 KB
  const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp']
  const VIDEO_EXT = ['mp4', 'mov', 'm4v', 'webm']

  const Thumbs = {
    kind(type, name) {
      const t = String(type || '').toLowerCase()
      const ext = extOf(name)
      if (/^image\/(png|jpe?g|webp|gif|bmp)/.test(t) || IMAGE_EXT.includes(ext)) return 'image'
      if (t === 'application/pdf' || ext === 'pdf') return 'pdf'
      if (t.startsWith('video/') || VIDEO_EXT.includes(ext)) return 'video'
      return null
    },

    async toBlob(source) {
      // Draw onto a white canvas at most THUMB_WIDTH wide, then compress
      // until it fits the server's size limit.
      const w = source.width || source.videoWidth
      const h = source.height || source.videoHeight
      if (!w || !h) throw new Error('Imagen vacía')
      let scale = Math.min(1, THUMB_WIDTH / w)
      for (let attempt = 0; attempt < 4; attempt++) {
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(w * scale))
        canvas.height = Math.max(1, Math.round(h * scale))
        const ctx = canvas.getContext('2d')
        ctx.fillStyle = '#fff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
        for (const [type, quality] of [['image/webp', 0.82], ['image/jpeg', 0.72]]) {
          const blob = await new Promise((r) => canvas.toBlob(r, type, quality))
          if (blob && blob.type === type && blob.size <= THUMB_MAX_BYTES) return blob
        }
        scale *= 0.7
      }
      throw new Error('La miniatura sigue siendo demasiado grande')
    },

    async fromImage(src) {
      const blob = typeof src === 'string' ? await (await fetch(src, { credentials: 'same-origin' })).blob() : src
      const bitmap = await createImageBitmap(blob)
      try {
        return await this.toBlob(bitmap)
      } finally {
        bitmap.close?.()
      }
    },

    async fromPdf(src) {
      await loadScript(PDFJS)
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER
      const params = typeof src === 'string' ? { url: src, withCredentials: true } : { data: new Uint8Array(await src.arrayBuffer()) }
      const doc = await window.pdfjsLib.getDocument(params).promise
      try {
        const page = await doc.getPage(1)
        const base = page.getViewport({ scale: 1 })
        const viewport = page.getViewport({ scale: Math.min(3, THUMB_WIDTH / base.width) })
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(viewport.width)
        canvas.height = Math.round(viewport.height)
        const ctx = canvas.getContext('2d')
        ctx.fillStyle = '#fff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        await page.render({ canvasContext: ctx, viewport }).promise
        return await this.toBlob(canvas)
      } finally {
        doc.destroy()
      }
    },

    fromVideo(src) {
      return new Promise((resolve, reject) => {
        const video = document.createElement('video')
        const objectUrl = typeof src === 'string' ? null : URL.createObjectURL(src)
        const cleanup = () => {
          clearTimeout(timer)
          video.removeAttribute('src')
          video.load()
          if (objectUrl) URL.revokeObjectURL(objectUrl)
        }
        const timer = setTimeout(() => {
          cleanup()
          reject(new Error('El vídeo tardó demasiado en cargar'))
        }, 45000)
        video.muted = true
        video.playsInline = true
        video.preload = 'auto'
        video.crossOrigin = 'use-credentials'
        video.onerror = () => {
          cleanup()
          reject(new Error('El navegador no puede leer este vídeo'))
        }
        // Videos often open on black: try a few points and keep the first
        // frame that isn't (almost) black.
        let points = []
        video.onloadeddata = () => {
          const d = video.duration
          points = Number.isFinite(d) && d > 0 ? [Math.min(1.5, d / 10), d * 0.25, d * 0.5, d * 0.75] : [0.5]
          video.currentTime = points.shift()
        }
        const isDark = () => {
          const probe = document.createElement('canvas')
          probe.width = 32
          probe.height = 18
          const ctx = probe.getContext('2d')
          ctx.drawImage(video, 0, 0, probe.width, probe.height)
          const px = ctx.getImageData(0, 0, probe.width, probe.height).data
          let sum = 0
          for (let i = 0; i < px.length; i += 4) sum += px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114
          return sum / (px.length / 4) < 14
        }
        video.onseeked = async () => {
          if (isDark()) {
            if (points.length) {
              video.currentTime = points.shift()
              return
            }
            // Never save an all-black thumbnail.
            cleanup()
            reject(new Error('no se encontró un fotograma con imagen'))
            return
          }
          try {
            const blob = await this.toBlob(video)
            cleanup()
            resolve(blob)
          } catch (err) {
            cleanup()
            reject(err)
          }
        }
        video.src = objectUrl || src
      })
    },

    // src: a File/Blob or a same-site URL (/api/files/...).
    async generate(src, type, name) {
      const kind = this.kind(type, name)
      if (kind === 'image') return this.fromImage(src)
      if (kind === 'pdf') return this.fromPdf(src)
      if (kind === 'video') return this.fromVideo(src)
      return null
    },

    async upload(assetId, blob) {
      const form = new FormData()
      form.append('thumbnail', blob, `thumb.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`)
      const res = await axios.post(`/api/assets/${assetId}/thumbnail`, form)
      return res.data.thumbnailUrl
    },

    async createFor(assetId, src, type, name) {
      const blob = await this.generate(src, type, name)
      if (!blob) return null
      return this.upload(assetId, blob)
    },
  }

  // Automatic thumbnail after a single upload from the existing modal.
  if (typeof api !== 'undefined' && api.createAsset) {
    const originalCreate = api.createAsset.bind(api)
    api.createAsset = async (data) => {
      const file = window.__bcUploadFile || document.querySelector('#upload-file')?.files?.[0]
      window.__bcUploadFile = null
      const result = await originalCreate(data)
      if (file && result?.id && !MultiUpload.running && Thumbs.kind(file.type, file.name)) {
        Thumbs.createFor(result.id, file, file.type, file.name)
          .then(async (url) => {
            if (!url) return
            notify('Miniatura generada automáticamente', 'success')
            try {
              state.assets = await api.getAssets({})
              render()
            } catch (e) {
              /* list refreshes on next load */
            }
          })
          .catch((err) => console.warn('Auto thumbnail failed:', err))
      }
      return result
    }
  }

  // ============================================================
  // 2. Filename detection (multi-upload)
  // ============================================================
  const norm = (s) =>
    String(s || '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
  const words = (s) => ` ${norm(s).replace(/[^a-z0-9+]+/g, ' ').trim()} `

  const LANGUAGES = [
    { code: 'ESP', label: 'Español', tokens: ['es', 'esp', 'spa', 'espanol', 'spanish', 'castellano'] },
    { code: 'ENG', label: 'English', tokens: ['en', 'eng', 'english', 'ingles'] },
    { code: 'POR', label: 'Português', tokens: ['pt', 'por', 'portugues', 'portuguese', 'br', 'bra'] },
    { code: 'FRA', label: 'Français', tokens: ['fr', 'fra', 'fre', 'french', 'frances'] },
    { code: 'ITA', label: 'Italiano', tokens: ['it', 'ita', 'italian', 'italiano'] },
    { code: 'DEU', label: 'Deutsch', tokens: ['de', 'deu', 'ger', 'german', 'aleman'] },
    { code: 'RUS', label: 'Русский', tokens: ['ru', 'rus', 'russian', 'ruso'] },
    { code: 'ARA', label: 'العربية', tokens: ['ar', 'ara', 'arabic', 'arabe'] },
  ]
  const REGIONS = ['GLOBAL', 'USA', 'LATAM', 'EUROPA', 'MENA', 'ASIA']

  // Keyword → material type `name` (see the material_types table).
  const CATEGORY_RULES = [
    [/\b(brand ?book|brandbook|guia de marca|brand guidelines?)\b/, 'brand_books'],
    [/\blogos?\b|\blogotipo/, 'logo'],
    [/\b(font|fonts|tipografia|typography|typeface)\b/, 'typography'],
    [/\bpackshots?\b|\bbodegon/, 'packshots'],
    [/\b(icons?|iconos?|graphic elements?)\b/, 'graphics'],
    [/\b(clinical|clinico|clinicos|estudios?|evidence|compendi\w*|white ?paper)\b/, 'medical'],
    [/\b(training|formacion|webinar|curso|course)\b/, 'training'],
    [/\b(social|post|posts|story|stories|reel|reels|instagram|facebook|linkedin)\b/, 'social'],
    [/\b(press|prensa|nota de prensa|press release|media kit)\b/, 'press'],
    [/\b(feria|ferias|event|events|evento|eventos|congress|congreso|stand|roll ?up|photocall)\b/, 'events'],
    [/\b(flyer|leaflet|bifold|trifold|diptico|triptico|sell ?sheet|sellsheet|catalogo|catalog|product sheet|ficha|one ?page|brochure|presentation|presentacion|company profile|treatment scheme|protocol\w*)\b/, 'sales_materials'],
    [/\b(banner|ads?|advertising|publicidad|campaign|campana|poster|cartel)\b/, 'marketing'],
  ]

  function detectFromFilename(fileName) {
    const ext = extOf(fileName)
    const base = fileName.replace(/\.[a-z0-9]{1,5}$/i, '')
    const w = words(base)
    const has = (token) => w.includes(` ${token} `)

    // Title: no extension, no "(3)" copy counters, tidy separators.
    const title = base
      .replace(/\s*\(\d+\)\s*$/g, '')
      .replace(/[_]+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim()

    // Language: the last language marker wins ("..._EN_v01" → EN).
    let language = null
    let pos = -1
    for (const lang of LANGUAGES) {
      for (const token of lang.tokens) {
        const idx = w.lastIndexOf(` ${token} `)
        if (idx > pos) {
          pos = idx
          language = lang.code
        }
      }
    }

    // Lines: every brand whose name appears as whole words.
    const brandIds = []
    for (const brand of state.brands || []) {
      const names = [brand.display_name, brand.name, String(brand.name || '').replace(/_/g, ' ')]
        .map((n) => words(n).trim())
        .filter((n) => n.length >= 3)
      if (names.some((n) => w.includes(` ${n} `) || w.replace(/ /g, '').includes(n.replace(/ /g, '')) && n.length >= 6)) brandIds.push(brand.id)
    }

    // Category: keywords first, then the file kind.
    let categoryName = null
    const text = w.trim()
    for (const [re, name] of CATEGORY_RULES) {
      if (re.test(text)) {
        categoryName = name
        break
      }
    }
    if (!categoryName) {
      if (VIDEO_EXT.includes(ext)) categoryName = 'video'
      else if (['ttf', 'otf', 'woff', 'woff2'].includes(ext)) categoryName = 'typography'
      else if (IMAGE_EXT.includes(ext) || ['svg', 'eps', 'ai'].includes(ext)) categoryName = 'images'
    }
    const materialType = (state.materialTypes || []).find((mt) => mt.name === categoryName)

    // Where it applies: one country ("C:MX") when the name says so,
    // otherwise a whole region, otherwise the batch default.
    let region = null
    if (has('cofepris') || has('mexico') || has('mex')) region = 'C:MX'
    else if (has('brasil') || has('anvisa') || has('br')) region = 'C:BR'
    else if (has('vietnam')) region = 'C:VN'
    else if (has('ucrania') || has('ukranian') || has('ukrainian')) region = 'C:UA'
    else if (has('latam')) region = 'LATAM'
    else if (has('usa') || has('fda')) region = 'USA'
    else if (has('mena') || has('gcc')) region = 'MENA'
    else if (has('asia')) region = 'ASIA'
    else if (has('global')) region = 'ALL'

    let regulatory = null
    if (/\bnon ?eu\b/.test(text) || has('noeu')) regulatory = 'NON-EU'
    else if (has('eu') || has('ue')) regulatory = 'EU'

    return { title, language, brandIds, materialTypeId: materialType?.id || null, region, regulatory }
  }

  // ============================================================
  // 3. Multi-upload
  // ============================================================
  const MultiUpload = {
    running: false,
    items: [],
    defaults: { language: '', countries: null, regulatory: 'GLOBAL', brandIds: [], materialTypeId: '' },
    geo: [],
    root: null,

    open() {
      BCGeo.load().then((g) => {
        this.geo = g
        if (this.defaults.countries === null) this.defaults.countries = g.flatMap((r) => r.countries.map((c) => c.code))
        this.paint()
      })
      if (!this.root) {
        this.root = document.createElement('div')
        this.root.id = 'bc-multi-upload'
        document.body.appendChild(this.root)
      }
      this.items = []
      this.paint()
    },

    close() {
      if (this.running && !confirm('Hay subidas en curso. ¿Cerrar igualmente? Las que falten no se subirán.')) return
      this.running = false
      if (this.root) this.root.innerHTML = ''
    },

    addFiles(fileList) {
      const MAX = 2.5 * 1024 ** 3
      for (const file of Array.from(fileList || [])) {
        if (file.size > MAX) {
          notify(`${file.name}: supera 2,5 GB`, 'error')
          continue
        }
        const d = detectFromFilename(file.name)
        this.items.push({
          key: Math.random().toString(36).slice(2),
          file,
          title: d.title,
          language: d.language || '',
          brandIds: d.brandIds,
          materialTypeId: d.materialTypeId || '',
          region: d.region || '',
          regulatory: d.regulatory || '',
          detected: d,
          status: 'pending',
          progress: 0,
          message: '',
        })
      }
      this.paint()
    },

    update(key, field, value) {
      const item = this.items.find((i) => i.key === key)
      if (!item) return
      if (field === 'brandIds') item.brandIds = Array.from(value.selectedOptions).map((o) => Number(o.value))
      else item[field] = value
    },

    remove(key) {
      this.items = this.items.filter((i) => i.key !== key)
      this.paint()
    },

    setDefault(field, el) {
      if (field === 'brandIds') this.defaults.brandIds = Array.from(el.selectedOptions).map((o) => Number(o.value))
      else this.defaults[field] = el.value
    },

    countriesFor(choice) {
      if (!choice) return this.defaults.countries || []
      if (choice === 'ALL') return this.geo.flatMap((r) => r.countries.map((c) => c.code))
      if (choice.startsWith('C:')) return [choice.slice(2)]
      return BCGeo.countriesOfRegion(this.geo, choice)
    },

    placeOptions() {
      const singles = new Set(this.items.map((i) => i.region).filter((r) => r && r.startsWith('C:')))
      const countryName = (code) => this.geo.flatMap((r) => r.countries).find((c) => c.code === code)?.name_es || code
      return [['', 'Por defecto'], ['ALL', 'Todos los países'], ...this.geo.map((r) => [r.code, `${r.name_es} (completa)`]), ...[...singles].map((c) => [c, `Solo ${countryName(c.slice(2))}`])]
    },

    resolved(item) {
      // Per-file value, else the shared default.
      return {
        language: item.language || this.defaults.language || 'ENG',
        countries: this.countriesFor(item.region),
        regulatory: item.regulatory || this.defaults.regulatory || 'GLOBAL',
        brandIds: item.brandIds.length ? item.brandIds : this.defaults.brandIds,
        materialTypeId: item.materialTypeId || this.defaults.materialTypeId || null,
      }
    },

    async start() {
      const pending = this.items.filter((i) => i.status === 'pending' || i.status === 'error')
      if (!pending.length) return
      if (pending.some((i) => !this.resolved(i).countries.length)) {
        notify('Hay archivos sin países: elige países por archivo o en «Valores por defecto».', 'error')
        return
      }
      const missingLine = pending.filter((i) => !this.resolved(i).brandIds.length)
      if (missingLine.length) {
        notify(`${missingLine.length} archivo(s) sin línea de producto: elige una por archivo o en «Valores por defecto».`, 'error')
        return
      }
      this.running = true
      this.paint()
      for (const item of pending) {
        if (!this.running) break
        await this.uploadOne(item)
      }
      this.running = false
      this.paint()
      const ok = this.items.filter((i) => i.status === 'done').length
      notify(`${ok} de ${this.items.length} materiales subidos`, ok === this.items.length ? 'success' : 'error')
      try {
        state.assets = await api.getAssets({})
        render()
      } catch (e) {
        /* ignore */
      }
    },

    async uploadOne(item) {
      const v = this.resolved(item)
      item.status = 'uploading'
      item.message = ''
      this.paintItem(item)
      try {
        const uploaded = await api.uploadFile(item.file, (p) => {
          item.progress = p
          this.paintItem(item)
        })
        const created = await api.createAsset({
          filename: uploaded.filename,
          original_filename: item.file.name,
          title: item.title || item.file.name,
          description: null,
          file_type: uploaded.fileType,
          file_size: uploaded.fileSize,
          file_url: uploaded.fileUrl,
          brand_ids: v.brandIds,
          sub_brand_id: null,
          material_type_id: v.materialTypeId ? Number(v.materialTypeId) : null,
          region: null,
          country: null,
          regulatory: v.regulatory,
          language: v.language,
          created_by: state.currentUser.id,
        })
        item.progress = 100
        if (created?.id && window.BCAdmin?.targeting) {
          try {
            await window.BCAdmin.targeting.save(created.id, { visibility: 'public', countries: v.countries, audience: [] })
          } catch (err) {
            item.message = 'Subido; revisa sus países (' + (err?.response?.data?.error || err.message) + ')'
          }
        }
        if (Thumbs.kind(item.file.type, item.file.name) && created?.id) {
          item.status = 'thumb'
          this.paintItem(item)
          try {
            await Thumbs.createFor(created.id, item.file, item.file.type, item.file.name)
          } catch (err) {
            item.message = 'Subido; sin miniatura (' + err.message + ')'
          }
        }
        item.status = 'done'
      } catch (err) {
        item.status = 'error'
        item.message = err?.response?.data?.error || err.message || 'Error'
      }
      this.paintItem(item)
    },

    optionList(options, selected) {
      return options.map(([value, label]) => `<option value="${esc(value)}" ${String(value) === String(selected) ? 'selected' : ''}>${esc(label)}</option>`).join('')
    },

    brandOptions(selected) {
      return (state.brands || []).map((b) => `<option value="${b.id}" ${selected.includes(b.id) ? 'selected' : ''}>${esc(b.display_name)}</option>`).join('')
    },

    typeOptions() {
      return [['', '—']].concat((state.materialTypes || []).map((t) => [t.id, t.display_name_es || t.display_name]))
    },

    statusBadge(item) {
      const map = {
        pending: ['Listo', 'is-pending'],
        uploading: [`Subiendo ${item.progress}%`, 'is-busy'],
        thumb: ['Creando miniatura…', 'is-busy'],
        done: ['Subido', 'is-done'],
        error: ['Error', 'is-error'],
      }
      const [label, cls] = map[item.status]
      return `<span class="bc-status ${cls}">${label}</span>`
    },

    itemRow(item) {
      const locked = item.status !== 'pending' && item.status !== 'error'
      const auto = (field) => (item.detected && ((field === 'brandIds' && item.detected.brandIds.length) || (field !== 'brandIds' && item.detected[field])) ? '<span class="bc-auto" title="Detectado en el nombre del archivo">auto</span>' : '')
      return `
        <div class="bc-mu-item" id="mu-${item.key}">
          <div class="bc-mu-item__head">
            <div class="bc-mu-item__file"><i class="fas fa-file" aria-hidden="true"></i> ${esc(item.file.name)} <small>${fmtSize(item.file.size)}</small></div>
            ${this.statusBadge(item)}
            ${locked ? '' : `<button type="button" class="ad-icon-btn" onclick="BCAdmin.multi.remove('${item.key}')" aria-label="Quitar"><i class="fas fa-xmark"></i></button>`}
          </div>
          <div class="bc-mu-progress"><span style="width:${item.progress}%"></span></div>
          ${item.message ? `<p class="bc-mu-msg">${esc(item.message)}</p>` : ''}
          <div class="bc-mu-grid" ${locked ? 'inert' : ''}>
            <label>Título ${auto('title')}<input class="form-input" value="${esc(item.title)}" oninput="BCAdmin.multi.update('${item.key}','title',this.value)"></label>
            <label>Líneas ${auto('brandIds')}<select class="form-input" multiple size="3" onchange="BCAdmin.multi.update('${item.key}','brandIds',this)">${this.brandOptions(item.brandIds)}</select></label>
            <label>Categoría ${auto('materialTypeId')}<select class="form-input" onchange="BCAdmin.multi.update('${item.key}','materialTypeId',this.value)">${this.optionList(this.typeOptions(), item.materialTypeId)}</select></label>
            <label>Idioma ${auto('language')}<select class="form-input" onchange="BCAdmin.multi.update('${item.key}','language',this.value)">${this.optionList([['', 'Por defecto']].concat(LANGUAGES.map((l) => [l.code, l.label])), item.language)}</select></label>
            <label>Países ${auto('region')}<select class="form-input" onchange="BCAdmin.multi.update('${item.key}','region',this.value)">${this.optionList(this.placeOptions(), item.region)}</select></label>
          </div>
        </div>`
    },

    paintItem(item) {
      const el = document.getElementById('mu-' + item.key)
      if (el) el.outerHTML = this.itemRow(item)
      const btn = document.getElementById('bc-mu-start')
      if (btn) btn.disabled = this.running
    },

    paint() {
      if (!this.root) return
      const d = this.defaults
      const pending = this.items.filter((i) => i.status === 'pending' || i.status === 'error').length
      this.root.innerHTML = `
        <div class="modal-overlay" onclick="BCAdmin.multi.close()">
          <div class="modal-content bc-mu" onclick="event.stopPropagation()" role="dialog" aria-modal="true" aria-labelledby="bc-mu-title">
            <div class="modal-header">
              <h3 class="modal-title" id="bc-mu-title">Subida múltiple</h3>
              <button onclick="BCAdmin.multi.close()" class="modal-close" aria-label="Cerrar"><i class="fas fa-times"></i></button>
            </div>
            <div class="modal-body">
              <div class="bc-drop" id="bc-drop" tabindex="0" role="button"
                   onclick="document.getElementById('bc-mu-input').click()"
                   onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();document.getElementById('bc-mu-input').click()}"
                   ondragover="event.preventDefault();this.classList.add('is-over')"
                   ondragleave="this.classList.remove('is-over')"
                   ondrop="event.preventDefault();this.classList.remove('is-over');BCAdmin.multi.addFiles(event.dataTransfer.files)">
                <i class="fas fa-cloud-arrow-up" aria-hidden="true"></i>
                <strong>Arrastra aquí los archivos</strong>
                <span>o haz clic para elegirlos. Título, línea, categoría, idioma y región se rellenan a partir del nombre del archivo; revísalos antes de subir.</span>
                <input id="bc-mu-input" type="file" multiple hidden onchange="BCAdmin.multi.addFiles(this.files); this.value=''">
              </div>

              <details class="bc-mu-defaults" ${this.items.length ? '' : 'open'}>
                <summary>Valores por defecto (para lo que no se detecte)</summary>
                <div class="bc-mu-grid">
                  <label>Líneas<select class="form-input" multiple size="3" onchange="BCAdmin.multi.setDefault('brandIds',this)">${this.brandOptions(d.brandIds)}</select></label>
                  <label>Categoría<select class="form-input" onchange="BCAdmin.multi.setDefault('materialTypeId',this)">${this.optionList(this.typeOptions(), d.materialTypeId)}</select></label>
                  <label>Idioma<select class="form-input" onchange="BCAdmin.multi.setDefault('language',this)">${this.optionList([['', 'English']].concat(LANGUAGES.map((l) => [l.code, l.label])), d.language)}</select></label>
                  <label>Regulatorio<select class="form-input" onchange="BCAdmin.multi.setDefault('regulatory',this)">${this.optionList([['GLOBAL', 'GLOBAL'], ['EU', 'EU'], ['NON-EU', 'NON-EU']], d.regulatory)}</select></label>
                </div>
                <div class="bc-mu-countries"><span class="bc-mu-countries__label">Países por defecto</span><div id="bc-mu-countries"></div></div>
              </details>

              <div class="bc-mu-list">${this.items.map((i) => this.itemRow(i)).join('')}</div>
            </div>
            <div class="modal-footer">
              <span class="bc-mu-count">${this.items.length ? `${this.items.length} archivo(s) · ${fmtSize(this.items.reduce((s, i) => s + i.file.size, 0))}` : ''}</span>
              <button type="button" class="btn-secondary" onclick="BCAdmin.multi.close()">Cerrar</button>
              <button type="button" class="btn-primary" id="bc-mu-start" onclick="BCAdmin.multi.start()" ${pending && !this.running ? '' : 'disabled'}>
                <i class="fas fa-upload"></i> Subir ${pending || ''}
              </button>
            </div>
          </div>
        </div>`
      const host = document.getElementById('bc-mu-countries')
      if (host && this.defaults.countries !== null && window.BCCountryPicker) {
        BCCountryPicker.mount(host, { value: this.defaults.countries, onChange: (v) => (this.defaults.countries = v) })
      }
    },
  }

  // ============================================================
  // 4. Catalog quality page
  // ============================================================
  const CHECK_COPY = {
    no_thumbnail: ['Sin miniatura', 'Se ven como un icono genérico en el catálogo.'],
    no_line: ['Sin línea de producto', 'Ningún distribuidor puede verlos.'],
    no_category: ['Sin categoría', 'No aparecen al filtrar por categoría.'],
    no_language: ['Sin idioma', 'No aparecen al filtrar por idioma.'],
    duplicate_title: ['Títulos repetidos', 'Difíciles de distinguir en búsquedas y listas.'],
    language_mismatch: ['Idioma distinto al del nombre', 'El nombre del archivo indica otro idioma: revisa cuál es el correcto.'],
    no_countries: ['Sin países', 'No lo ve ningún distribuidor: elige sus países.'],
    no_description: ['Sin descripción', 'La búsqueda tiene menos texto con el que encontrarlos.'],
    draft: ['En borrador', 'Solo los ve el equipo interno.'],
    never_downloaded: ['Sin descargas en un año', 'Candidatos a revisar, actualizar o archivar.'],
    huge_file: ['Archivos de más de 500 MB', 'Lentos de descargar para los distribuidores.'],
  }

  // Checks that "Edición en lote" can fix in one go: [field, hint].
  const FIXABLE = {
    no_line: ['brands', 'Elige la línea y se añade a todos.'],
    no_category: ['categories', 'Marca una o varias categorías y se añaden a todos.'],
    no_language: ['language', 'Elige el idioma y se aplica a todos.'],
    language_mismatch: ['language', 'Revisa la lista y fija el idioma correcto.'],
    no_countries: ['countries', 'Marca los países y se añaden a todos.'],
    draft: ['status', 'Publícalos todos de una vez.'],
  }
  const Quality = {
    fix(checkId) {
      const ch = (this.data?.checks || []).find((c) => c.id === checkId)
      if (!ch || !FIXABLE[checkId]) return
      BCAdmin.bulk.open(ch.items.map((i) => i.id), FIXABLE[checkId][0])
    },
    data: null,
    loading: false,
    open: null,
    backfill: null, // { done, failed, total, running }

    async load() {
      this.loading = true
      try {
        const res = await axios.get('/api/admin/catalog-quality')
        this.data = res.data
      } catch (err) {
        notify('No se pudo cargar el informe de calidad', 'error')
      } finally {
        this.loading = false
        render()
      }
    },

    toggle(id) {
      this.open = this.open === id ? null : id
      render()
    },

    async runBackfill() {
      const items = (this.data?.checks.find((c) => c.id === 'no_thumbnail')?.items || []).filter((i) => Thumbs.kind(i.file_type, i.filename || i.title))
      if (!items.length) return
      this.backfill = { done: 0, failed: [], total: items.length, running: true }
      render()
      for (const item of items) {
        const url = item.file_url || `/api/files/${item.filename}`
        try {
          await Thumbs.createFor(item.id, url, item.file_type, item.filename || item.title)
          this.backfill.done++
        } catch (err) {
          this.backfill.failed.push(`${item.title}: ${err.message}`)
        }
        render()
      }
      this.backfill.running = false
      notify(`Miniaturas creadas: ${this.backfill.done} de ${items.length}`, this.backfill.failed.length ? 'error' : 'success')
      await this.load()
    },

    render() {
      if (!this.data && !this.loading) this.load()
      if (!this.data) return `<div class="bc-page"><h1 class="ad-page-title">Calidad del catálogo</h1><p class="bc-muted">Analizando el catálogo…</p></div>`
      const d = this.data
      const thumbable = (d.checks.find((c) => c.id === 'no_thumbnail')?.items || []).filter((i) => Thumbs.kind(i.file_type, i.filename || i.title)).length
      const bf = this.backfill
      const sev = { high: 'Importante', medium: 'Conviene revisar', low: 'Mejora', info: 'Informativo' }
      return `
        <div class="bc-page">
          <header class="bc-page__head">
            <div>
              <h1 class="ad-page-title">Calidad del catálogo</h1>
              <p class="bc-muted">${d.total} materiales analizados. Corrige lo importante primero: es lo que más afecta a lo que ven los distribuidores.</p>
            </div>
            <div class="bc-score" style="--score:${d.score}"><strong>${d.score}</strong><span>/100</span></div>
          </header>

          ${thumbable || bf ? `
            <div class="bc-callout">
              <i class="fas fa-wand-magic-sparkles" aria-hidden="true"></i>
              <div>
                ${bf ? `<strong>${bf.running ? 'Creando miniaturas…' : 'Miniaturas terminadas'}</strong> ${bf.done} de ${bf.total}${bf.failed.length ? ` · ${bf.failed.length} sin poder generar` : ''}
                       ${bf.failed.length && !bf.running ? `<ul class="bc-small">${bf.failed.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}`
                     : `<strong>${thumbable} material(es) sin miniatura se pueden completar automáticamente</strong> (imágenes, primera página de PDF y fotograma de vídeo).`}
              </div>
              ${!bf?.running && thumbable ? `<button class="btn-primary" onclick="BCAdmin.quality.runBackfill()"><i class="fas fa-image"></i> Generar miniaturas</button>` : ''}
            </div>` : ''}

          <div class="bc-checks">
            ${d.checks.map((ch) => {
              const [title, help] = CHECK_COPY[ch.id] || [ch.id, '']
              const open = this.open === ch.id
              return `
                <section class="bc-check ${ch.count ? '' : 'is-ok'}">
                  <button class="bc-check__head" onclick="BCAdmin.quality.toggle('${ch.id}')" aria-expanded="${open}" ${ch.count ? '' : 'disabled'}>
                    <span class="bc-check__count">${ch.count}</span>
                    <span class="bc-check__text"><strong>${title}</strong><small>${help}</small></span>
                    <span class="bc-sev bc-sev--${ch.severity}">${ch.count ? sev[ch.severity] : 'Todo bien'}</span>
                    ${ch.count ? `<i class="fas fa-chevron-${open ? 'up' : 'down'}" aria-hidden="true"></i>` : '<i class="fas fa-check" aria-hidden="true"></i>'}
                  </button>
                  ${open && FIXABLE[ch.id] && window.BCAdmin?.bulk ? `
                    <div class="bc-check__fix">
                      <button class="btn-primary bc-small-btn" onclick="BCAdmin.quality.fix('${ch.id}')"><i class="fas fa-wand-magic-sparkles" aria-hidden="true"></i> Corregir ${ch.count === 1 ? 'este material' : `los ${ch.count} a la vez`}</button>
                      <span class="bc-muted">${FIXABLE[ch.id][1]}</span>
                    </div>` : ''}
                  ${open ? `
                    <ul class="bc-check__list">
                      ${ch.items.slice(0, 200).map((i) => `
                        <li>
                          <span>${esc(i.title)}${i.note ? ` <small class="bc-muted">· ${esc(i.note)}</small>` : ''}${i.file_size && ch.id === 'huge_file' ? ` <small class="bc-muted">· ${fmtSize(i.file_size)}</small>` : ''}</span>
                          <a class="btn-secondary bc-small-btn" href="/admin/edit-asset/${i.id}" target="_blank" rel="noopener">Editar</a>
                        </li>`).join('')}
                    </ul>` : ''}
                </section>`
            }).join('')}
          </div>
        </div>`
    },
  }

  // ============================================================
  // 5. Kits page
  // ============================================================
  const Kits = {
    list: null,
    editing: null, // { id?, title, title_en, description, description_en, asset_ids }
    search: '',

    async load() {
      if (this._loading) return
      this._loading = true
      try {
        const [res] = await Promise.all([
          axios.get('/api/kits'),
          // The asset picker searches the library list.
          (state.assets || []).length ? null : api.getAssets({}).then((list) => (state.assets = list)),
        ])
        this.list = res.data.kits
      } catch (err) {
        this.list = []
        notify('No se pudieron cargar los kits', 'error')
      } finally {
        this._loading = false
      }
      render()
    },

    link(kit) {
      return `${location.origin}/catalog-v2?kit=${encodeURIComponent(kit.slug)}`
    },

    copy(slug) {
      const kit = this.list.find((k) => k.slug === slug)
      navigator.clipboard?.writeText(this.link(kit)).then(() => notify('Enlace copiado', 'success'))
    },

    edit(id) {
      const kit = id ? this.list.find((k) => k.id === id) : null
      this.editing = kit
        ? { id: kit.id, title: kit.title, title_en: kit.title_en || '', description: kit.description || '', description_en: kit.description_en || '', asset_ids: [...kit.asset_ids] }
        : { title: '', title_en: '', description: '', description_en: '', asset_ids: [] }
      this.search = ''
      render()
    },

    field(name, value) {
      if (this.editing) this.editing[name] = value
    },

    addAsset(id) {
      if (!this.editing.asset_ids.includes(id)) this.editing.asset_ids.push(id)
      render()
      document.getElementById('bc-kit-search')?.focus()
    },

    removeAsset(id) {
      this.editing.asset_ids = this.editing.asset_ids.filter((x) => x !== id)
      render()
    },

    setSearch(value) {
      this.search = value
      const box = document.getElementById('bc-kit-results')
      if (box) box.innerHTML = this.resultsMarkup()
    },

    resultsMarkup() {
      const q = norm(this.search).trim()
      if (q.length < 2) return ''
      const hits = (state.assets || [])
        .filter((a) => !this.editing.asset_ids.includes(a.id) && norm(`${a.title} ${a.original_filename} ${a.id}`).includes(q))
        .slice(0, 8)
      if (!hits.length) return '<p class="bc-muted bc-small">Sin resultados</p>'
      return hits.map((a) => `<button type="button" class="bc-kit-hit" onclick="BCAdmin.kits.addAsset(${a.id})"><i class="fas fa-plus"></i> ${esc(a.title || a.original_filename)}</button>`).join('')
    },

    async save() {
      const e = this.editing
      if (!e.title.trim()) return notify('Ponle un nombre al kit', 'error')
      if (!e.asset_ids.length) return notify('Añade al menos un material', 'error')
      try {
        if (e.id) await axios.put(`/api/kits/${e.id}`, e)
        else await axios.post('/api/kits', e)
        notify('Kit guardado', 'success')
        this.editing = null
        await this.load()
      } catch (err) {
        notify(err?.response?.data?.error || 'No se pudo guardar el kit', 'error')
      }
    },

    async remove(id) {
      if (!confirm('¿Borrar este kit? Los materiales no se borran.')) return
      await axios.delete(`/api/kits/${id}`)
      notify('Kit borrado', 'success')
      await this.load()
    },

    assetById(id) {
      return (state.assets || []).find((a) => a.id === id)
    },

    render() {
      if (this.list === null) {
        this.load()
        return `<div class="bc-page"><h1 class="ad-page-title">Kits</h1><p class="bc-muted">Cargando…</p></div>`
      }
      const e = this.editing
      return `
        <div class="bc-page">
          <header class="bc-page__head">
            <div>
              <h1 class="ad-page-title">Kits</h1>
              <p class="bc-muted">Selecciones de materiales listas para compartir con un enlace (por ejemplo, «Lanzamiento Smartker 2026»). Cada distribuidor ve solo los materiales de sus líneas y regiones. También puedes crearlos desde el catálogo seleccionando materiales.</p>
            </div>
            ${e ? '' : `<button class="btn-primary" onclick="BCAdmin.kits.edit()"><i class="fas fa-plus"></i> Nuevo kit</button>`}
          </header>

          ${e ? `
            <section class="bc-card bc-kit-edit">
              <h2>${e.id ? 'Editar kit' : 'Nuevo kit'}</h2>
              <div class="bc-mu-grid">
                <label>Nombre (ES)<input class="form-input" value="${esc(e.title)}" oninput="BCAdmin.kits.field('title',this.value)"></label>
                <label>Nombre (EN)<input class="form-input" value="${esc(e.title_en)}" oninput="BCAdmin.kits.field('title_en',this.value)"></label>
                <label>Descripción (ES)<textarea class="form-input" rows="2" oninput="BCAdmin.kits.field('description',this.value)">${esc(e.description)}</textarea></label>
                <label>Descripción (EN)<textarea class="form-input" rows="2" oninput="BCAdmin.kits.field('description_en',this.value)">${esc(e.description_en)}</textarea></label>
              </div>
              <h3>Materiales (${e.asset_ids.length})</h3>
              <ol class="bc-kit-assets">
                ${e.asset_ids.map((id) => {
                  const a = this.assetById(id)
                  return `<li><span>${esc(a ? a.title || a.original_filename : '#' + id)}</span><button class="ad-icon-btn" onclick="BCAdmin.kits.removeAsset(${id})" aria-label="Quitar"><i class="fas fa-xmark"></i></button></li>`
                }).join('')}
              </ol>
              <label class="bc-kit-search">Añadir materiales
                <input id="bc-kit-search" class="form-input" placeholder="Busca por título o ID…" value="${esc(this.search)}" oninput="BCAdmin.kits.setSearch(this.value)">
              </label>
              <div id="bc-kit-results" class="bc-kit-results">${this.resultsMarkup()}</div>
              <div class="bc-actions">
                <button class="btn-secondary" onclick="BCAdmin.kits.editing=null; render()">Cancelar</button>
                <button class="btn-primary" onclick="BCAdmin.kits.save()"><i class="fas fa-save"></i> Guardar kit</button>
              </div>
            </section>` : ''}

          ${this.list.length ? `
            <div class="bc-kit-list">
              ${this.list.map((k) => `
                <article class="bc-card bc-kit">
                  <div>
                    <h3>${esc(k.title)}</h3>
                    <p class="bc-muted bc-small">${k.asset_ids.length} materiales · ${esc(k.author_name || '')} · ${esc(String(k.updated_at || '').slice(0, 10))}</p>
                    ${k.description ? `<p class="bc-small">${esc(k.description)}</p>` : ''}
                  </div>
                  <div class="bc-actions">
                    <button class="btn-secondary bc-small-btn" onclick="BCAdmin.kits.copy('${esc(k.slug)}')"><i class="fas fa-link"></i> Copiar enlace</button>
                    <a class="btn-secondary bc-small-btn" href="/catalog-v2?kit=${encodeURIComponent(k.slug)}" target="_blank" rel="noopener"><i class="fas fa-eye"></i> Ver</a>
                    <button class="btn-secondary bc-small-btn" onclick="BCAdmin.kits.edit(${k.id})"><i class="fas fa-pen"></i> Editar</button>
                    <button class="btn-secondary bc-small-btn" onclick="BCAdmin.kits.remove(${k.id})"><i class="fas fa-trash"></i></button>
                  </div>
                </article>`).join('')}
            </div>` : e ? '' : '<p class="bc-muted">Todavía no hay kits.</p>'}
        </div>`
    },
  }

  // ============================================================
  // 6. Email digest preview (admin)
  // ============================================================
  const Digest = {
    data: null,
    days: 14,
    preview: null,

    async load() {
      try {
        const res = await axios.get(`/api/admin/digest?days=${this.days}`)
        this.data = res.data
      } catch (err) {
        this.data = { users: [], recipients: 0, days: this.days }
        notify('No se pudo calcular el resumen', 'error')
      }
      render()
    },

    setDays(value) {
      this.days = Number(value)
      this.data = null
      render()
    },

    async show(userId) {
      try {
        const res = await axios.get(`/api/admin/digest/${userId}?days=${this.days}`)
        this.preview = res.data
        render()
      } catch (err) {
        notify('No se pudo generar la vista previa', 'error')
      }
    },

    render() {
      if (!this.data) {
        if (this.data === null && !this._loading) {
          this._loading = true
          this.load().finally(() => (this._loading = false))
        }
        return `<div class="bc-page"><h1 class="ad-page-title">Resumen de novedades por email</h1><p class="bc-muted">Calculando…</p></div>`
      }
      const d = this.data
      const p = this.preview
      return `
        <div class="bc-page">
          <header class="bc-page__head">
            <div>
              <h1 class="ad-page-title">Resumen de novedades por email</h1>
              <p class="bc-muted">Un email cada dos semanas. Cada distribuidor recibe solo los materiales nuevos y los actualizados de sus líneas y su país, en su idioma, con enlace a la última versión.</p>
            </div>
            <label class="bc-inline">Periodo
              <select class="form-input" onchange="BCAdmin.digest.setDays(this.value)">
                ${[7, 14, 30].map((n) => `<option value="${n}" ${n === this.days ? 'selected' : ''}>Últimos ${n} días</option>`).join('')}
              </select>
            </label>
          </header>
          <div class="bc-callout bc-callout--warn">
            <i class="fas fa-circle-pause" aria-hidden="true"></i>
            <div><strong>Envío desactivado.</strong> Esto es solo una vista previa: no se envía ningún email desde v2. Se activará cuando lo apruebes, con un envío programado cada dos semanas.</div>
          </div>
          <p><strong>${d.recipients}</strong> de ${d.users.length} distribuidores recibirían el email en este periodo.</p>
          <div class="bc-table-wrap">
            <table class="bc-table">
              <thead><tr><th>Usuario</th><th>Idioma</th><th>Nuevos</th><th>Actualizados</th><th>Acepta emails</th><th></th></tr></thead>
              <tbody>
                ${d.users.slice(0, 300).map((u) => `
                  <tr>
                    <td><strong>${esc(u.name)}</strong><br><small class="bc-muted">${esc(u.email)}</small></td>
                    <td>${u.language.toUpperCase()}</td>
                    <td>${u.count}</td>
                    <td>${u.updated || 0}</td>
                    <td>${u.optIn ? 'Sí' : 'No'}</td>
                    <td>${u.count || u.updated ? `<button class="btn-secondary bc-small-btn" onclick="BCAdmin.digest.show(${u.id})">Vista previa</button>` : ''}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
        ${p ? `
          <div class="modal-overlay" onclick="BCAdmin.digest.preview=null; render()">
            <div class="modal-content" style="max-width:680px" onclick="event.stopPropagation()" role="dialog" aria-modal="true" aria-label="Vista previa del email">
              <div class="modal-header">
                <h3 class="modal-title">Para: ${esc(p.to)}<br><small class="bc-muted">Asunto: ${esc(p.subject)}</small></h3>
                <button class="modal-close" onclick="BCAdmin.digest.preview=null; render()" aria-label="Cerrar"><i class="fas fa-times"></i></button>
              </div>
              <iframe class="bc-email-frame" sandbox="" srcdoc="${esc(p.html)}" title="Vista previa del email"></iframe>
            </div>
          </div>` : ''}`
    },
  }

  // ============================================================
  // Wiring
  // ============================================================
  window.BCAdmin = {
    thumbs: Thumbs,
    detect: detectFromFilename,
    multi: MultiUpload,
    quality: Quality,
    kits: Kits,
    digest: Digest,
    isStaff: isStaffUser,
    isAdmin: isAdminUser,
    // Pages added to app.js's router (see render()).
    renderPage(page) {
      if (page === 'quality') return Quality.render()
      if (page === 'kits') return Kits.render()
      if (page === 'digest') return isAdminUser() ? Digest.render() : ''
      return ''
    },
    onNavigate(page) {
      // Fresh data each time a tool page is opened.
      if (page === 'quality') Quality.data = null
      if (page === 'kits') {
        Kits.list = null
        Kits.editing = null
      }
      if (page === 'digest') Digest.data = null
    },
  }
})()
