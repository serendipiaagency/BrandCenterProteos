// Brand Center v2 — country picker shared by the admin panel (uploads, user
// editor) and the asset edit page.
//
// Ticking a region includes all of its countries; then untick the ones that
// don't apply (e.g. Switzerland in Europe). "Seleccionar todo" replaces the
// old "GLOBAL". Value: an array of ISO country codes.
//
//   const picker = BCCountryPicker.mount(el, { value, allowed, onChange })
//   picker.get() / picker.set(codes)
;(function () {
  'use strict'

  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch])
  const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  let geoPromise = null
  const BCGeo = {
    load(force) {
      if (!geoPromise || force) {
        geoPromise = fetch('/api/geo', { credentials: 'same-origin' })
          .then((r) => {
            if (!r.ok) throw new Error('geo ' + r.status)
            return r.json()
          })
          .then((d) => d.regions)
          .catch((err) => {
            geoPromise = null
            throw err
          })
      }
      return geoPromise
    },
    // "Europa (completa), México" — short human summary of a selection.
    describe(regions, codes) {
      const set = new Set(codes)
      const all = regions.every((r) => r.countries.every((c) => set.has(c.code)))
      if (all && set.size) return 'Todos los países'
      if (!set.size) return 'Ningún país'
      const parts = []
      regions.forEach((r) => {
        const inc = r.countries.filter((c) => set.has(c.code))
        if (!inc.length) return
        if (inc.length === r.countries.length) parts.push(`${r.name_es} (completa)`)
        else if (inc.length > r.countries.length / 2) parts.push(`${r.name_es} sin ${r.countries.filter((c) => !set.has(c.code)).map((c) => c.name_es).join(', ')}`)
        else inc.forEach((c) => parts.push(c.name_es))
      })
      return parts.join(' · ')
    },
    // Name -> ISO code using the browser's own country names, in Spanish
    // and English ("Kosovo" -> XK, "Luxemburgo" -> LU).
    guess(name) {
      const q = norm(name).trim()
      if (!q || typeof Intl === 'undefined' || !Intl.DisplayNames) return null
      if (!BCGeo._iso) {
        BCGeo._iso = []
        const es = new Intl.DisplayNames(['es'], { type: 'region' })
        const en = new Intl.DisplayNames(['en'], { type: 'region' })
        const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
        for (const a of A) for (const b of A) {
          const code = a + b
          let nameEs
          let nameEn
          try {
            nameEs = es.of(code)
            nameEn = en.of(code)
          } catch {
            continue
          }
          if (!nameEs || nameEs === code || /desconocida|unknown/i.test(nameEs + nameEn)) continue
          BCGeo._iso.push({ code, name_es: nameEs, name_en: nameEn, keys: [norm(nameEs), norm(nameEn), code.toLowerCase()] })
        }
      }
      return BCGeo._iso.find((x) => x.keys.includes(q)) || BCGeo._iso.find((x) => x.keys.some((k) => k.length > 3 && (k.startsWith(q) || q.startsWith(k)))) || null
    },
    async addCountry(body) {
      const res = await fetch('/api/geo/countries', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'No se pudo añadir el país')
      return BCGeo.load(true)
    },
    countriesOfRegion(regions, code) {
      return (regions.find((r) => r.code === code)?.countries || []).map((c) => c.code)
    },
  }

  let uid = 0

  function mount(el, opts = {}) {
    const id = 'bccp' + ++uid
    const state = {
      regions: [],
      value: new Set(opts.value || []),
      allowed: opts.allowed ? new Set(opts.allowed) : null,
      open: new Set(),
      query: '',
    }
    const allowed = (code) => !state.allowed || state.allowed.has(code)
    const canAdd = () => (opts.canAdd !== undefined ? !!opts.canAdd : ((window.state && window.state.currentUser && window.state.currentUser.permissions) || []).includes('taxonomy.manage'))
    const addBox = () => {
      const q = state.query.trim()
      if (q.length < 3 || !canAdd()) return ''
      const known = state.regions.flatMap((r) => r.countries.map((c) => ({ ...c, region: r })))
      const g = BCGeo.guess(q)
      const existing = g && known.find((c) => c.code === g.code)
      if (existing) {
        return `<p class="bccp__add-note">${esc(existing.name_es)} ya está dado de alta en ${esc(existing.region.name_es)}${allowed(existing.code) ? '' : ', pero queda fuera de tu zona'}.</p>`
      }
      return `
        <div class="bccp__add" role="group" aria-label="Añadir país">
          <p class="bccp__add-title"><strong>«${esc(q)}»</strong> no está dado de alta. Puedes añadirlo:</p>
          <div class="bccp__add-row">
            <label>Nombre<input class="bccp__add-in" data-add="name_es" value="${esc(g ? g.name_es : q)}"></label>
            <label>Código ISO<input class="bccp__add-in bccp__add-code" data-add="code" maxlength="2" value="${esc(g ? g.code : '')}" placeholder="XK"></label>
            <label>Región<select class="bccp__add-in" data-add="region_code"><option value="">Elige…</option>${state.regions.map((r) => `<option value="${esc(r.code)}">${esc(r.name_es)}</option>`).join('')}</select></label>
            <button type="button" class="bccp__btn bccp__btn--primary" data-act="add-country" data-en="${esc(g ? g.name_en : '')}">Añadir y marcar</button>
          </div>
          <p class="bccp__add-error" role="alert" hidden></p>
        </div>`
    }
    const emit = () => opts.onChange && opts.onChange(Array.from(state.value))

    function paint() {
      const q = norm(state.query)
      const visibleRegions = state.regions
        .map((r) => ({ ...r, countries: r.countries.filter((c) => allowed(c.code)) }))
        .filter((r) => r.countries.length)
      const allCodes = visibleRegions.flatMap((r) => r.countries.map((c) => c.code))
      const summary = BCGeo.describe(visibleRegions, Array.from(state.value).filter(allowed))
      el.innerHTML = `
        <div class="bccp" id="${id}">
          <div class="bccp__bar">
            <button type="button" class="bccp__btn" data-act="all">Seleccionar todo</button>
            <button type="button" class="bccp__btn" data-act="none">Quitar todo</button>
            <input type="search" class="bccp__search" placeholder="Buscar país…" value="${esc(state.query)}" aria-label="Buscar país">
          </div>
          <p class="bccp__summary" aria-live="polite"><strong>${Array.from(state.value).filter(allowed).length}</strong> de ${allCodes.length} países · ${esc(summary)}</p>
          <div class="bccp__regions">
            ${visibleRegions.map((r) => {
              const codes = r.countries.map((c) => c.code)
              const inc = codes.filter((c) => state.value.has(c)).length
              const status = inc === 0 ? 'none' : inc === codes.length ? 'all' : 'some'
              const matches = q ? r.countries.filter((c) => norm(c.name_es + ' ' + c.name_en + ' ' + c.code).includes(q)) : r.countries
              if (q && !matches.length) return ''
              const open = state.open.has(r.code) || !!q
              return `
                <div class="bccp__region is-${status}">
                  <div class="bccp__head">
                    <label class="bccp__check">
                      <input type="checkbox" data-region="${r.code}" ${status === 'all' ? 'checked' : ''} ${status === 'some' ? 'data-indeterminate="1"' : ''}>
                      <span class="bccp__name">${esc(r.name_es)}</span>
                    </label>
                    <span class="bccp__count">${inc}/${codes.length}</span>
                    <button type="button" class="bccp__toggle" data-open="${r.code}" aria-expanded="${open}">${open ? 'Ocultar países' : status === 'some' ? 'Ver excluidos' : 'Ver países'}</button>
                  </div>
                  ${open ? `
                    <div class="bccp__countries">
                      ${matches.map((c) => `<button type="button" class="bccp__chip" data-country="${c.code}" aria-pressed="${state.value.has(c.code)}" title="${state.value.has(c.code) ? 'Incluido: clic para excluir' : 'Excluido: clic para incluir'}">${esc(c.name_es)}</button>`).join('')}
                    </div>` : ''}
                </div>`
            }).join('')}
          </div>
          ${q && !visibleRegions.some((r) => r.countries.some((c) => norm(c.name_es + ' ' + c.name_en + ' ' + c.code).includes(q))) ? `<p class="bccp__add-note">Ningún país coincide con «${esc(state.query)}».</p>${addBox()}` : ''}
          <p class="bccp__hint">Al marcar una región se incluyen todos sus países. Despliégala para excluir los que no apliquen.</p>
        </div>`
      el.querySelectorAll('[data-indeterminate]').forEach((cb) => (cb.indeterminate = true))
    }

    el.addEventListener('click', (e) => {
      const t = e.target.closest('button')
      if (!t || !el.contains(t)) return
      if (t.dataset.act === 'add-country') {
        const box = t.closest('.bccp__add')
        const val = (k) => box.querySelector(`[data-add="${k}"]`).value.trim()
        const body = { name_es: val('name_es'), code: val('code').toUpperCase(), region_code: val('region_code'), name_en: t.dataset.en || val('name_es') }
        const err = box.querySelector('.bccp__add-error')
        const fail = (msg) => {
          err.textContent = msg
          err.hidden = false
        }
        if (!body.name_es) return fail('Escribe el nombre del país.')
        if (!/^[A-Z]{2}$/.test(body.code)) return fail('El código ISO son 2 letras (por ejemplo, XK para Kosovo).')
        if (!body.region_code) return fail('Elige la región a la que pertenece.')
        t.disabled = true
        t.textContent = 'Añadiendo…'
        BCGeo.addCountry(body).then((regions) => {
          state.regions = regions
          if (state.allowed) state.allowed.add(body.code)
          state.value.add(body.code)
          state.open.add(body.region_code)
          state.query = ''
          paint()
          emit()
        }).catch((e2) => {
          t.disabled = false
          t.textContent = 'Añadir y marcar'
          fail(e2.message)
        })
        return
      }
      if (t.dataset.act === 'all') state.regions.forEach((r) => r.countries.forEach((c) => allowed(c.code) && state.value.add(c.code)))
      else if (t.dataset.act === 'none') Array.from(state.value).forEach((c) => allowed(c) && state.value.delete(c))
      else if (t.dataset.open) state.open.has(t.dataset.open) ? state.open.delete(t.dataset.open) : state.open.add(t.dataset.open)
      else if (t.dataset.country) state.value.has(t.dataset.country) ? state.value.delete(t.dataset.country) : state.value.add(t.dataset.country)
      else return
      paint()
      if (!t.dataset.open) emit()
    })
    el.addEventListener('change', (e) => {
      const cb = e.target
      if (!cb.dataset || !cb.dataset.region) return
      const codes = BCGeo.countriesOfRegion(state.regions, cb.dataset.region).filter(allowed)
      const allIn = codes.every((c) => state.value.has(c))
      codes.forEach((c) => (allIn ? state.value.delete(c) : state.value.add(c)))
      paint()
      emit()
    })
    el.addEventListener('input', (e) => {
      if (!e.target.classList.contains('bccp__search')) return
      state.query = e.target.value
      const pos = e.target.selectionStart
      paint()
      const box = el.querySelector('.bccp__search')
      box.focus()
      box.setSelectionRange(pos, pos)
    })

    el.innerHTML = '<p class="bccp__summary">Cargando países…</p>'
    const ready = BCGeo.load().then((regions) => {
      state.regions = regions
      paint()
    }).catch(() => {
      el.innerHTML = '<p class="bccp__summary">No se pudieron cargar los países. Recarga la página.</p>'
    })

    return {
      ready,
      get: () => Array.from(state.value),
      set(codes) {
        state.value = new Set(codes || [])
        if (state.regions.length) paint()
      },
      setAllowed(codes) {
        state.allowed = codes ? new Set(codes) : null
        if (state.regions.length) paint()
      },
    }
  }

  window.BCGeo = BCGeo
  window.BCCountryPicker = { mount }
})()
