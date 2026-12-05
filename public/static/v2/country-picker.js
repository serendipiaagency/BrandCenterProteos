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
    countriesOfRegion(regions, code) {
      return (regions.find((r) => r.code === code)?.countries || []).map((c) => c.code)
    },
  }

  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch])
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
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
          <p class="bccp__hint">Al marcar una región se incluyen todos sus países. Despliégala para excluir los que no apliquen.</p>
        </div>`
      el.querySelectorAll('[data-indeterminate]').forEach((cb) => (cb.indeterminate = true))
    }

    el.addEventListener('click', (e) => {
      const t = e.target.closest('button')
      if (!t || !el.contains(t)) return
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
