// Brand Center v2 — people and markets in the admin panel (on top of app.js
// and admin-tools.js):
//   · Usuarios: search and filters (country, region, role, area manager,
//     language, status, line), editor with countries, invitation links and
//     "Ver como usuario".
//   · Roles: create/edit roles and tick their permissions.
//   · Regiones y países: move countries between regions, add countries.
//   · Métricas por zona: activity of an area manager's distributors.
//   · Uploads: included/excluded countries and private materials.
// Pages are drawn by app.js's render() through BCAdmin.renderPage().
;(function () {
  'use strict'

  const esc = (v) => (typeof adEscape === 'function' ? adEscape(v) : String(v == null ? '' : v))
  const notify = (msg, type = 'success') => (typeof showNotification === 'function' ? showNotification(msg, type) : console.log(msg))
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const perms = () => state.currentUser?.permissions || []
  const has = (p) => perms().includes(p)
  const apiError = (err, fallback) => err?.response?.data?.error || fallback
  const fmtDate = (v) => {
    if (!v) return '—'
    const d = new Date(String(v).replace(' ', 'T') + (String(v).includes('Z') ? '' : 'Z'))
    return isNaN(d) ? '—' : d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
  }
  const MATERIAL_LANGS = [['ESP', 'Español'], ['ENG', 'English'], ['POR', 'Português']]

  // Shared overlay host outside #app, so app.js re-renders don't wipe it.
  function overlay() {
    let el = document.getElementById('bc-people-overlay')
    if (!el) {
      el = document.createElement('div')
      el.id = 'bc-people-overlay'
      document.body.appendChild(el)
    }
    return el
  }
  function closeOverlay() {
    overlay().innerHTML = ''
  }

  // ============================================================
  // Usuarios
  // ============================================================
  const People = {
    data: null,
    geo: null,
    roles: null,
    filters: { q: '', country: '', region: '', role: '', manager: '', language: '', status: 'active', line: '' },
    limit: 60,
    editing: null,
    picker: null,

    async load() {
      if (this._loading) return
      this._loading = true
      try {
        const [people, geo, roles] = await Promise.all([
          axios.get('/api/people'),
          BCGeo.load(),
          axios.get('/api/roles').catch(() => ({ data: { roles: [] } })),
        ])
        this.data = people.data
        this.geo = geo
        this.roles = roles.data.roles
      } catch (err) {
        this.data = { people: [], managers: [] }
        notify(apiError(err, 'No se pudieron cargar los usuarios'), 'error')
      } finally {
        this._loading = false
      }
      render()
    },

    roleName(key) {
      return this.roles?.find((r) => r.key === key)?.name || key
    },
    countryName(code) {
      for (const r of this.geo || []) {
        const c = r.countries.find((x) => x.code === code)
        if (c) return c.name_es
      }
      return code
    },
    countriesSummary(codes, role) {
      const r = this.roles?.find((x) => x.key === role)
      if (r && r.permissions.includes('catalog.all')) return '<span class="bc-muted">Todos (equipo interno)</span>'
      if (!codes.length) return '<span class="bc-warn">Sin países</span>'
      if (codes.length <= 2) return esc(codes.map((c) => this.countryName(c)).join(', '))
      return esc(BCGeo.describe(this.geo || [], codes)).slice(0, 80) + (codes.length > 2 ? ` <small class="bc-muted">(${codes.length})</small>` : '')
    },

    setFilter(key, value) {
      this.filters[key] = value
      this.limit = 60
      const body = document.getElementById('bc-people-body')
      if (body) body.innerHTML = this.rows()
      const count = document.getElementById('bc-people-count')
      if (count) count.textContent = this.filtered().length
    },

    filtered() {
      const f = this.filters
      const q = norm(f.q).trim()
      const regionCountries = f.region ? new Set(BCGeo.countriesOfRegion(this.geo || [], f.region)) : null
      return (this.data?.people || []).filter((p) => {
        if (f.status === 'active' && !p.active) return false
        if (f.status === 'inactive' && p.active) return false
        if (f.role && p.role !== f.role) return false
        if (f.language && p.language !== f.language) return false
        if (f.country && !p.countries.includes(f.country)) return false
        if (regionCountries && !p.countries.some((c) => regionCountries.has(c))) return false
        if (f.manager && !(p.managers || []).includes(Number(f.manager))) return false
        if (f.line && !p.brands_access.includes(Number(f.line))) return false
        if (q && !norm(`${p.name} ${p.email} ${p.distributor || ''} ${p.country_text || ''}`).includes(q)) return false
        return true
      }).sort((a, b) => a.name.localeCompare(b.name, 'es'))
    },

    rows() {
      const list = this.filtered()
      if (!list.length) return `<tr><td colspan="8" class="bc-empty-row">Ningún usuario con estos filtros.</td></tr>`
      const canViewAs = this.data.canViewAs
      const canManage = this.data.canManage
      return list.slice(0, this.limit).map((p) => `
        <tr class="${p.active ? '' : 'is-inactive'}">
          <td><strong>${esc(p.name)}</strong><br><small class="bc-muted">${esc(p.email)}</small></td>
          <td>${esc(this.roleName(p.role))}</td>
          <td>${this.countriesSummary(p.countries, p.role)}</td>
          <td>${esc(p.distributor || '—')}</td>
          <td>${esc(p.language || '—')}</td>
          <td>${fmtDate(p.last_login)}</td>
          <td><span class="bc-pill ${p.active ? 'is-on' : 'is-off'}">${p.active ? 'Activo' : 'Inactivo'}</span></td>
          <td class="bc-row-actions">
            ${canManage ? `<button class="bc-icon-action" onclick="BCAdmin.people.edit(${p.id})" title="Editar" aria-label="Editar a ${esc(p.name)}"><i class="fas fa-pen"></i></button>` : ''}
            ${canManage && p.active ? `<button class="bc-icon-action" onclick="BCAdmin.people.invite(${p.id})" title="Enlace de invitación para compartir" aria-label="Enlace de invitación para ${esc(p.name)}"><i class="fas fa-link"></i></button>` : ''}
            ${canViewAs && p.active && p.id !== state.currentUser.id && p.role !== 'admin' ? `<button class="bc-icon-action" onclick="BCAdmin.people.viewAs(${p.id})" title="Ver el catálogo como este usuario" aria-label="Ver como ${esc(p.name)}"><i class="fas fa-eye"></i></button>` : ''}
          </td>
        </tr>`).join('') + (list.length > this.limit ? `<tr><td colspan="8" class="bc-empty-row"><button class="btn-secondary" onclick="BCAdmin.people.limit += 100; document.getElementById('bc-people-body').innerHTML = BCAdmin.people.rows()">Mostrar más (${list.length - this.limit})</button></td></tr>` : '')
    },

    select(key, label, options) {
      return `<label class="bc-filter"><span>${label}</span><select class="form-input" onchange="BCAdmin.people.setFilter('${key}', this.value)">
        ${options.map(([v, l]) => `<option value="${esc(v)}" ${String(this.filters[key]) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`
    },

    render() {
      if (!this.data) {
        this.load()
        return `<div class="bc-page"><h1 class="ad-page-title">Usuarios</h1><p class="bc-muted">Cargando…</p></div>`
      }
      const people = this.data.people
      const usedCountries = new Set(people.flatMap((p) => p.countries))
      const countryOptions = (this.geo || []).flatMap((r) => r.countries).filter((c) => usedCountries.has(c.code)).sort((a, b) => a.name_es.localeCompare(b.name_es, 'es'))
      const roleKeys = Array.from(new Set(people.map((p) => p.role)))
      const lines = (state.brands || []).filter((b) => b.active !== 0)
      const zone = this.data.zone
      return `
        <div class="bc-page bc-page--wide">
          <header class="bc-page__head">
            <div>
              <h1 class="ad-page-title">Usuarios</h1>
              <p class="bc-muted"><span id="bc-people-count">${this.filtered().length}</span> de ${people.length} ${zone ? `en tu zona (${esc(zone.map((c) => this.countryName(c)).join(', '))})` : 'usuarios'}.</p>
            </div>
            <div class="bc-actions">
              ${has('users.manage') && this.data.scope === 'all' ? `<a class="btn-secondary" href="/api/users/export"><i class="fas fa-file-excel"></i> Exportar</a>` : ''}
              ${this.data.canManage ? `<button class="btn-primary" onclick="BCAdmin.people.edit()"><i class="fas fa-user-plus"></i> Nuevo usuario</button>` : ''}
            </div>
          </header>
          <div class="bc-filters">
            <label class="bc-filter bc-filter--search"><span>Buscar</span>
              <input class="form-input" type="search" placeholder="Nombre, email o distribuidor…" value="${esc(this.filters.q)}" oninput="BCAdmin.people.setFilter('q', this.value)">
            </label>
            ${this.select('country', 'País', [['', 'Todos'], ...countryOptions.map((c) => [c.code, c.name_es])])}
            ${this.select('region', 'Región', [['', 'Todas'], ...(this.geo || []).map((r) => [r.code, r.name_es])])}
            ${this.select('role', 'Rol', [['', 'Todos'], ...roleKeys.map((k) => [k, this.roleName(k)])])}
            ${this.data.managers.length ? this.select('manager', 'Area manager', [['', 'Todos'], ...this.data.managers.map((m) => [m.id, m.name])]) : ''}
            ${this.select('language', 'Idioma', [['', 'Todos'], ['ESP', 'Español'], ['ENG', 'English']])}
            ${this.select('line', 'Línea', [['', 'Todas'], ...lines.map((b) => [b.id, b.display_name])])}
            ${this.select('status', 'Estado', [['active', 'Activos'], ['inactive', 'Inactivos'], ['', 'Todos']])}
          </div>
          <div class="bc-table-wrap">
            <table class="bc-table">
              <thead><tr><th>Usuario</th><th>Rol</th><th>Países</th><th>Distribuidor</th><th>Idioma</th><th>Último acceso</th><th>Estado</th><th></th></tr></thead>
              <tbody id="bc-people-body">${this.rows()}</tbody>
            </table>
          </div>
        </div>`
    },

    // ---------- editor ----------
    edit(id) {
      const p = id ? this.data.people.find((x) => x.id === id) : null
      const zone = this.data.zone
      this.editing = p
        ? { ...p, brands_access: [...p.brands_access], countries: [...p.countries], material_languages: [...(p.material_languages || [])] }
        : { id: null, name: '', email: '', role: 'distributor', distributor: '', language: 'ESP', active: true, brands_access: [], countries: zone ? [...zone] : [], material_languages: ['ESP'] }
      const e = this.editing
      const roles = (this.roles || []).filter((r) => this.data.allowedRoles.includes(r.key))
      const lines = (state.brands || []).filter((b) => b.active !== 0)
      overlay().innerHTML = `
        <div class="modal-overlay" onclick="BCAdmin.people.close()">
          <div class="modal-content bc-editor" onclick="event.stopPropagation()" role="dialog" aria-modal="true" aria-labelledby="bc-ed-title">
            <div class="modal-header">
              <h3 class="modal-title" id="bc-ed-title">${p ? 'Editar usuario' : 'Nuevo usuario'}</h3>
              <button class="modal-close" onclick="BCAdmin.people.close()" aria-label="Cerrar"><i class="fas fa-times"></i></button>
            </div>
            <div class="modal-body">
              <div class="bc-mu-grid">
                <label>Nombre<input class="form-input" id="ed-name" value="${esc(e.name)}" autocomplete="off"></label>
                <label>Email<input class="form-input" id="ed-email" type="email" value="${esc(e.email)}" autocomplete="off"></label>
                <label>Rol<select class="form-input" id="ed-role">${roles.map((r) => `<option value="${r.key}" ${r.key === e.role ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>
                <label>Distribuidor<input class="form-input" id="ed-distributor" value="${esc(e.distributor || '')}" placeholder="Empresa"></label>
                <label>Idioma de la cuenta<select class="form-input" id="ed-language">
                  <option value="ESP" ${e.language === 'ESP' ? 'selected' : ''}>Español</option>
                  <option value="ENG" ${e.language !== 'ESP' ? 'selected' : ''}>English</option></select></label>
                <label class="bc-switch-row">Estado
                  <span><input type="checkbox" id="ed-active" ${e.active ? 'checked' : ''}> Activo (puede entrar)</span></label>
              </div>

              <fieldset class="bc-fieldset">
                <legend>Idiomas de los materiales que ve</legend>
                <div class="bc-checks-inline">
                  ${MATERIAL_LANGS.map(([code, label]) => `<label><input type="checkbox" class="ed-lang" value="${code}" ${e.material_languages.includes(code) ? 'checked' : ''}> ${label}</label>`).join('')}
                </div>
                <p class="bc-muted bc-small">Los materiales sin idioma (logos, imágenes, packshots) se ven siempre. Si no marcas ninguno, ve todos los idiomas.</p>
              </fieldset>

              <fieldset class="bc-fieldset">
                <legend>Líneas de producto</legend>
                <div class="bc-checks-grid">
                  ${lines.map((b) => `<label><input type="checkbox" class="ed-line" value="${b.id}" ${e.brands_access.includes(b.id) ? 'checked' : ''}> ${esc(b.display_name)}</label>`).join('')}
                </div>
                <div class="bc-actions bc-actions--left"><button type="button" class="btn-secondary bc-small-btn" onclick="document.querySelectorAll('.ed-line').forEach((c) => (c.checked = true))">Todas</button><button type="button" class="btn-secondary bc-small-btn" onclick="document.querySelectorAll('.ed-line').forEach((c) => (c.checked = false))">Ninguna</button></div>
              </fieldset>

              <fieldset class="bc-fieldset">
                <legend>Países ${zone ? '(de tu zona)' : ''}</legend>
                <div id="ed-countries"></div>
              </fieldset>
              <p class="bc-form-error" id="ed-error" role="alert" hidden></p>
            </div>
            <div class="modal-footer">
              ${!p ? `<label class="bc-inline-check"><input type="checkbox" id="ed-invite" checked> Crear enlace de invitación</label>` : ''}
              <button class="btn-secondary" onclick="BCAdmin.people.close()">Cancelar</button>
              <button class="btn-primary" id="ed-save" onclick="BCAdmin.people.save()"><i class="fas fa-save"></i> ${p ? 'Guardar' : 'Crear usuario'}</button>
            </div>
          </div>
        </div>`
      this.picker = BCCountryPicker.mount(document.getElementById('ed-countries'), { value: e.countries, allowed: zone })
      document.getElementById('ed-name').focus()
    },

    close() {
      this.editing = null
      closeOverlay()
    },

    async save() {
      const e = this.editing
      const val = (id) => document.getElementById(id)?.value
      const body = {
        name: val('ed-name'),
        email: val('ed-email'),
        role: val('ed-role'),
        distributor: val('ed-distributor'),
        language: val('ed-language'),
        active: document.getElementById('ed-active').checked,
        brands_access: Array.from(document.querySelectorAll('.ed-line:checked')).map((c) => Number(c.value)),
        material_languages: Array.from(document.querySelectorAll('.ed-lang:checked')).map((c) => c.value),
        countries: this.picker.get(),
      }
      const errorBox = document.getElementById('ed-error')
      const fail = (msg) => {
        errorBox.textContent = msg
        errorBox.hidden = false
      }
      if (!body.name.trim() || !body.email.trim()) return fail('Nombre y email son obligatorios.')
      if (['distributor', 'agency'].includes(body.role) && !body.countries.length) return fail('Elige al menos un país: sin países no verá ningún material.')
      const button = document.getElementById('ed-save')
      button.disabled = true
      try {
        if (e.id) {
          await axios.put(`/api/people/${e.id}`, body)
          notify('Usuario guardado', 'success')
          this.close()
        } else {
          const res = await axios.post('/api/people', { ...body, invite: document.getElementById('ed-invite').checked })
          this.close()
          if (res.data.invite_url) this.showInvite({ name: body.name, email: body.email }, res.data.invite_url, res.data.invite_days)
          else notify('Usuario creado', 'success')
        }
        this.data = null
        render()
      } catch (err) {
        button.disabled = false
        fail(apiError(err, 'No se pudo guardar'))
      }
    },

    // ---------- invitation links ----------
    async invite(id) {
      const p = this.data.people.find((x) => x.id === id)
      try {
        const res = await axios.post(`/api/people/${id}/invite`)
        this.showInvite(p, res.data.invite_url, res.data.invite_days)
      } catch (err) {
        notify(apiError(err, 'No se pudo crear el enlace'), 'error')
      }
    },

    showInvite(person, url, days) {
      const text = `Hola ${person.name.split(' ')[0]}, este es tu acceso al Brand Center de PBSerum. Abre el enlace para crear tu contraseña (caduca en ${days} días): ${url}`
      overlay().innerHTML = `
        <div class="modal-overlay" onclick="BCAdmin.people.close()">
          <div class="modal-content" style="max-width:560px" onclick="event.stopPropagation()" role="dialog" aria-modal="true" aria-labelledby="bc-inv-title">
            <div class="modal-header">
              <h3 class="modal-title" id="bc-inv-title">Enlace de invitación</h3>
              <button class="modal-close" onclick="BCAdmin.people.close()" aria-label="Cerrar"><i class="fas fa-times"></i></button>
            </div>
            <div class="modal-body">
              <p>Comparte este enlace con <strong>${esc(person.name)}</strong>. Al abrirlo creará su contraseña y entrará directamente. Sirve una sola vez y caduca en ${days} días.</p>
              <div class="bc-invite-link"><input class="form-input" id="bc-inv-url" value="${esc(url)}" readonly onclick="this.select()"></div>
              <p class="bc-muted bc-small">Así no depende de que el email llegue: puedes pegarlo en WhatsApp, Teams o en tu propio correo.</p>
            </div>
            <div class="modal-footer">
              <a class="btn-secondary" href="https://wa.me/?text=${encodeURIComponent(text)}" target="_blank" rel="noopener"><i class="fab fa-whatsapp"></i> WhatsApp</a>
              <a class="btn-secondary" href="mailto:${encodeURIComponent(person.email || '')}?subject=${encodeURIComponent('Tu acceso al Brand Center de PBSerum')}&body=${encodeURIComponent(text)}"><i class="fas fa-envelope"></i> Email</a>
              <button class="btn-primary" onclick="navigator.clipboard.writeText(document.getElementById('bc-inv-url').value).then(() => showNotification('Enlace copiado', 'success'))"><i class="fas fa-copy"></i> Copiar enlace</button>
            </div>
          </div>
        </div>`
      document.getElementById('bc-inv-url').select()
    },

    // ---------- view as ----------
    async viewAs(id) {
      try {
        const res = await axios.post(`/api/admin/view-as/${id}`)
        window.open(res.data.redirect || '/catalog-v2', '_blank', 'noopener')
        notify('Abriendo el catálogo como ese usuario en otra pestaña', 'success')
      } catch (err) {
        notify(apiError(err, 'No se pudo abrir la vista'), 'error')
      }
    },
  }

  // ============================================================
  // Roles
  // ============================================================
  const Roles = {
    data: null,
    editing: null,

    async load() {
      if (this._loading) return
      this._loading = true
      try {
        this.data = (await axios.get('/api/roles')).data
      } catch (err) {
        this.data = { roles: [], permissions: [] }
        notify(apiError(err, 'No se pudieron cargar los roles'), 'error')
      } finally {
        this._loading = false
      }
      render()
    },

    edit(key) {
      const r = key ? this.data.roles.find((x) => x.key === key) : null
      this.editing = r ? { ...r, permissions: [...r.permissions] } : { key: null, name: '', description: '', permissions: [], scope: 'all', system: false }
      render()
    },

    toggle(perm, on) {
      const set = new Set(this.editing.permissions)
      on ? set.add(perm) : set.delete(perm)
      this.editing.permissions = Array.from(set)
    },

    async save() {
      const e = this.editing
      e.name = document.getElementById('role-name').value
      e.description = document.getElementById('role-desc').value
      e.scope = document.querySelector('input[name="role-scope"]:checked')?.value || 'all'
      try {
        if (e.key) await axios.put(`/api/roles/${e.key}`, e)
        else await axios.post('/api/roles', e)
        notify('Rol guardado', 'success')
        this.editing = null
        this.data = null
        People.roles = null
        People.data = null
        render()
      } catch (err) {
        notify(apiError(err, 'No se pudo guardar el rol'), 'error')
      }
    },

    async remove(key) {
      if (!confirm('¿Borrar este rol?')) return
      try {
        await axios.delete(`/api/roles/${key}`)
        notify('Rol borrado', 'success')
        this.data = null
        render()
      } catch (err) {
        notify(apiError(err, 'No se pudo borrar el rol'), 'error')
      }
    },

    render() {
      if (!this.data) {
        this.load()
        return `<div class="bc-page"><h1 class="ad-page-title">Roles</h1><p class="bc-muted">Cargando…</p></div>`
      }
      const e = this.editing
      const permList = this.data.permissions
      const label = (k) => permList.find((p) => p.key === k)?.es || k
      return `
        <div class="bc-page">
          <header class="bc-page__head">
            <div>
              <h1 class="ad-page-title">Roles</h1>
              <p class="bc-muted">Cada rol decide qué puede hacer quien lo tiene. «Solo sus países» limita la gestión de usuarios y las métricas a los países asignados a esa persona (por ejemplo, un area manager).</p>
            </div>
            ${e ? '' : '<button class="btn-primary" onclick="BCAdmin.roles.edit()"><i class="fas fa-plus"></i> Nuevo rol</button>'}
          </header>
          ${e ? `
            <section class="bc-card">
              <h2 class="bc-card__title">${e.key ? 'Editar rol' : 'Nuevo rol'}</h2>
              <div class="bc-mu-grid">
                <label>Nombre<input class="form-input" id="role-name" value="${esc(e.name)}"></label>
                <label>Descripción<input class="form-input" id="role-desc" value="${esc(e.description || '')}"></label>
              </div>
              <fieldset class="bc-fieldset" ${e.key === 'admin' ? 'disabled' : ''}>
                <legend>Alcance</legend>
                <div class="bc-checks-inline">
                  <label><input type="radio" name="role-scope" value="all" ${e.scope !== 'zone' ? 'checked' : ''}> Toda la organización</label>
                  <label><input type="radio" name="role-scope" value="zone" ${e.scope === 'zone' ? 'checked' : ''}> Solo sus países</label>
                </div>
              </fieldset>
              <fieldset class="bc-fieldset" ${e.key === 'admin' ? 'disabled' : ''}>
                <legend>Permisos</legend>
                ${e.key === 'admin' ? '<p class="bc-muted bc-small">El rol Administrador siempre tiene todos los permisos.</p>' : ''}
                <div class="bc-perm-list">
                  ${permList.map((p) => `
                    <label class="bc-perm">
                      <input type="checkbox" ${e.permissions.includes(p.key) ? 'checked' : ''} onchange="BCAdmin.roles.toggle('${p.key}', this.checked)">
                      <span><strong>${esc(p.es)}</strong>${p.help ? `<small>${esc(p.help)}</small>` : ''}</span>
                    </label>`).join('')}
                </div>
                <p class="bc-muted bc-small">Sin ningún permiso, el rol solo ve el catálogo de sus líneas y países (como un distribuidor).</p>
              </fieldset>
              <div class="bc-actions">
                <button class="btn-secondary" onclick="BCAdmin.roles.editing = null; render()">Cancelar</button>
                <button class="btn-primary" onclick="BCAdmin.roles.save()"><i class="fas fa-save"></i> Guardar rol</button>
              </div>
            </section>` : ''}
          <div class="bc-role-list">
            ${this.data.roles.map((r) => `
              <article class="bc-card bc-role">
                <div class="bc-role__main">
                  <h3>${esc(r.name)} <small class="bc-muted">· ${r.users} usuario(s)${r.scope === 'zone' ? ' · solo sus países' : ''}</small></h3>
                  ${r.description ? `<p class="bc-muted bc-small">${esc(r.description)}</p>` : ''}
                  <div class="bc-tags">${r.permissions.length ? r.permissions.map((p) => `<span class="bc-tag">${esc(label(p))}</span>`).join('') : '<span class="bc-tag bc-tag--plain">Solo catálogo</span>'}</div>
                </div>
                <div class="bc-actions">
                  <button class="btn-secondary bc-small-btn" onclick="BCAdmin.roles.edit('${r.key}')"><i class="fas fa-pen"></i> Editar</button>
                  ${r.system ? '' : `<button class="btn-secondary bc-small-btn" onclick="BCAdmin.roles.remove('${r.key}')"><i class="fas fa-trash"></i></button>`}
                </div>
              </article>`).join('')}
          </div>
        </div>`
    },
  }

  // ============================================================
  // Regiones y países
  // ============================================================
  const Geo = {
    regions: null,
    async load() {
      try {
        this.regions = await BCGeo.load(true)
      } catch {
        this.regions = []
      }
      render()
    },
    async move(code, region) {
      try {
        await axios.put(`/api/geo/countries/${code}`, { region_code: region })
        notify('País movido', 'success')
        await this.load()
      } catch (err) {
        notify(apiError(err, 'No se pudo mover'), 'error')
      }
    },
    async rename(code) {
      const r = this.regions.find((x) => x.code === code)
      const name = prompt('Nombre de la región (español):', r.name_es)
      if (!name) return
      const nameEn = prompt('Nombre en inglés:', r.name_en) || name
      await axios.put(`/api/geo/regions/${code}`, { name_es: name, name_en: nameEn })
      await this.load()
    },
    guess(name) {
      const g = window.BCGeo && BCGeo.guess(name)
      if (!g) return
      document.getElementById('geo-code').value = g.code
      document.getElementById('geo-en').value = g.name_en
    },
    async add() {
      const body = { code: document.getElementById('geo-code').value, name_es: document.getElementById('geo-es').value, name_en: document.getElementById('geo-en').value, region_code: document.getElementById('geo-region').value }
      try {
        await axios.post('/api/geo/countries', body)
        notify('País añadido', 'success')
        await this.load()
      } catch (err) {
        notify(apiError(err, 'No se pudo añadir'), 'error')
      }
    },
    render() {
      if (!this.regions) {
        this.load()
        return `<div class="bc-page"><h1 class="ad-page-title">Regiones y países</h1><p class="bc-muted">Cargando…</p></div>`
      }
      const options = (sel) => this.regions.map((r) => `<option value="${r.code}" ${r.code === sel ? 'selected' : ''}>${esc(r.name_es)}</option>`).join('')
      return `
        <div class="bc-page bc-page--wide">
          <header class="bc-page__head">
            <div>
              <h1 class="ad-page-title">Regiones y países</h1>
              <p class="bc-muted">Al subir un material, elegir una región incluye todos estos países. Mueve un país de región si en la práctica lo lleváis desde otra. Los cambios valen para lo que se suba o edite a partir de ahora.</p>
            </div>
            ${has('taxonomy.manage') ? `<a class="btn-secondary" href="/api/admin/classification.xlsx"><i class="fas fa-file-excel"></i> Excel de clasificación</a>` : ''}
          </header>
          <div class="bc-geo">
            ${this.regions.map((r) => `
              <section class="bc-card bc-geo__region">
                <h2 class="bc-card__title">${esc(r.name_es)} <small class="bc-muted">${r.countries.length} países</small>
                  <button class="ad-icon-btn" onclick="BCAdmin.geo.rename('${r.code}')" aria-label="Renombrar región" title="Renombrar"><i class="fas fa-pen"></i></button></h2>
                <ul class="bc-geo__list">
                  ${r.countries.map((c) => `
                    <li><span>${esc(c.name_es)} <small class="bc-muted">${c.code}</small></span>
                      <select class="form-input bc-geo__move" aria-label="Región de ${esc(c.name_es)}" onchange="BCAdmin.geo.move('${c.code}', this.value)">${options(r.code)}</select></li>`).join('')}
                </ul>
              </section>`).join('')}
          </div>
          <section class="bc-card">
            <h2 class="bc-card__title">Añadir un país</h2>
            <div class="bc-mu-grid">
              <label>Nombre en español<input class="form-input" id="geo-es" placeholder="Escribe el nombre y se rellena el resto" oninput="BCAdmin.geo.guess(this.value)"></label>
              <label>Código ISO (2 letras)<input class="form-input" id="geo-code" maxlength="2" placeholder="LU"></label>
              <label>Nombre en inglés<input class="form-input" id="geo-en"></label>
              <label>Región<select class="form-input" id="geo-region">${options('EUROPA')}</select></label>
            </div>
            <div class="bc-actions"><button class="btn-primary" onclick="BCAdmin.geo.add()"><i class="fas fa-plus"></i> Añadir</button></div>
          </section>
        </div>`
    },
  }

  // ============================================================
  // Métricas por zona
  // ============================================================
  const Zone = {
    data: null,
    days: 30,
    manager: '',
    chart: null,

    async load() {
      if (this._loading) return
      this._loading = true
      try {
        this.data = (await axios.get(`/api/admin/zone-stats?days=${this.days}${this.manager ? `&manager=${this.manager}` : ''}`)).data
      } catch (err) {
        this.data = null
        notify(apiError(err, 'No se pudieron cargar las métricas'), 'error')
      } finally {
        this._loading = false
      }
      render()
    },

    set(key, value) {
      this[key] = value
      this.data = null
      render()
    },

    drawChart() {
      const canvas = document.getElementById('bc-zone-chart')
      if (!canvas || !this.data || typeof Chart === 'undefined') return
      this.chart?.destroy()
      const d = this.data.daily
      this.chart = new Chart(canvas, {
        type: 'line',
        data: {
          labels: d.map((x) => x.day.slice(5)),
          datasets: [
            { label: 'Descargas', data: d.map((x) => x.downloads), borderColor: '#0071f2', backgroundColor: '#0071f2', tension: 0.3 },
            { label: 'Visualizaciones', data: d.map((x) => x.views), borderColor: '#7a8699', backgroundColor: '#7a8699', tension: 0.3 },
            { label: 'Accesos', data: d.map((x) => x.logins), borderColor: '#13a36f', backgroundColor: '#13a36f', tension: 0.3 },
          ],
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } },
      })
    },

    render() {
      if (!this.data) {
        this.load()
        return `<div class="bc-page"><h1 class="ad-page-title">Métricas por zona</h1><div class="bc-kpis" aria-busy="true" aria-label="Calculando">${'<div class="bc-kpi"><span class="ux-skel ux-skel--title"></span><span class="ux-skel ux-skel--short"></span></div>'.repeat(5)}</div><section class="ux-panel ux-skel-panel"><span class="ux-skel ux-skel--title"></span><span class="ux-skel"></span><span class="ux-skel"></span></section></div>`
      }
      const d = this.data
      const zoneLabel = d.zone ? d.zone.map((c) => People.countryName(c)).join(', ') : 'Toda la organización'
      const kpi = (n, l) => `<div class="bc-kpi"><strong>${n}</strong><span>${l}</span></div>`
      const top = (rows) => rows.length ? `<ol class="bc-top">${rows.map((r) => `<li><span>${esc(r.title || '#' + r.asset_id)}</span><strong>${r.n}</strong></li>`).join('')}</ol>` : '<p class="bc-muted bc-small">Sin actividad en este periodo.</p>'
      requestAnimationFrame(() => this.drawChart())
      return `
        <div class="bc-page bc-page--wide">
          <header class="bc-page__head">
            <div>
              <h1 class="ad-page-title">Métricas por zona</h1>
              <p class="bc-muted">${esc(d.manager ? `${d.manager.name}: ` : '')}${esc(zoneLabel)}</p>
            </div>
            <div class="bc-actions">
              ${d.managers.length ? `<label class="bc-inline">Area manager
                <select class="form-input" onchange="BCAdmin.zone.set('manager', this.value)">
                  <option value="">Toda la organización</option>
                  ${d.managers.map((m) => `<option value="${m.id}" ${String(m.id) === String(this.manager) ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}
                </select></label>` : ''}
              <label class="bc-inline">Periodo
                <select class="form-input" onchange="BCAdmin.zone.set('days', this.value)">
                  ${[7, 30, 90, 365].map((n) => `<option value="${n}" ${n === Number(this.days) ? 'selected' : ''}>${n === 365 ? 'Último año' : `Últimos ${n} días`}</option>`).join('')}
                </select></label>
            </div>
          </header>
          <div class="bc-kpis">
            ${kpi(d.summary.users, 'distribuidores')}
            ${kpi(d.summary.activeUsers, 'con actividad')}
            ${kpi(d.summary.logins, 'accesos')}
            ${kpi(d.summary.downloads, 'descargas')}
            ${kpi(d.summary.views, 'materiales vistos')}
          </div>
          ${window.BCAdmin?.home?.zonePanel ? `<div class="bc-zone-glance">${BCAdmin.home.zonePanel(d)}</div>` : ''}
          <section class="bc-card"><h2 class="bc-card__title">Actividad diaria</h2><div class="bc-chart"><canvas id="bc-zone-chart" aria-label="Actividad diaria"></canvas></div></section>
          <div class="bc-two">
            <section class="bc-card"><h2 class="bc-card__title">Más descargados</h2>${top(d.topDownloads)}</section>
            <section class="bc-card"><h2 class="bc-card__title">Más vistos</h2>${top(d.topViews)}</section>
          </div>
          <section class="bc-card">
            <h2 class="bc-card__title">Por país</h2>
            <div class="bc-table-wrap"><table class="bc-table"><thead><tr><th>País</th><th>Distribuidores</th><th>Descargas</th></tr></thead>
              <tbody>${d.byCountry.map((r) => `<tr><td>${esc(r.name)}</td><td>${r.users}</td><td>${r.downloads}</td></tr>`).join('')}</tbody></table></div>
          </section>
          <section class="bc-card">
            <h2 class="bc-card__title">Distribuidores</h2>
            <div class="bc-table-wrap"><table class="bc-table">
              <thead><tr><th>Usuario</th><th>Distribuidor</th><th>Último acceso</th><th>Accesos</th><th>Descargas</th><th>Vistos</th><th></th></tr></thead>
              <tbody>${d.byUser.map((u) => `
                <tr class="${u.active ? '' : 'is-inactive'}">
                  <td><strong>${esc(u.name)}</strong><br><small class="bc-muted">${esc(u.email)}</small></td>
                  <td>${esc(u.distributor || '—')}</td><td>${fmtDate(u.last_login)}</td>
                  <td>${u.logins}</td><td>${u.downloads}</td><td>${u.views}</td>
                  <td>${has('users.view_as') && u.active ? `<button class="btn-secondary bc-small-btn" onclick="BCAdmin.people.viewAs(${u.id})">Ver como</button>` : ''}</td>
                </tr>`).join('')}</tbody></table></div>
          </section>
        </div>`
    },
  }

  // ============================================================
  // Uploads: countries + private audience
  // ============================================================
  const Targeting = {
    // Value for the upload modal, kept across app.js re-renders.
    upload: { countries: null, visibility: 'public', audience: [] },
    picker: null,
    people: null,

    async loadPeople() {
      if (!this.people) {
        try {
          this.people = (await axios.get('/api/people')).data.people.filter((p) => p.active)
        } catch {
          this.people = []
        }
      }
      return this.people
    },

    // Called after every render(): mounts the picker in the upload modal.
    mountUpload() {
      const host = document.getElementById('upload-targeting')
      if (!host || host.dataset.mounted) return
      host.dataset.mounted = '1'
      host.innerHTML = `
        <div class="bc-vis" role="radiogroup" aria-label="Visibilidad">
          <label><input type="radio" name="up-vis" value="public" ${this.upload.visibility !== 'private' ? 'checked' : ''}> Por países</label>
          <label><input type="radio" name="up-vis" value="private" ${this.upload.visibility === 'private' ? 'checked' : ''}> Privado (solo usuarios concretos)</label>
        </div>
        <div id="up-countries" ${this.upload.visibility === 'private' ? 'hidden' : ''}></div>
        <div id="up-audience" ${this.upload.visibility === 'private' ? '' : 'hidden'}></div>`
      host.querySelectorAll('input[name="up-vis"]').forEach((r) => r.addEventListener('change', () => {
        this.upload.visibility = host.querySelector('input[name="up-vis"]:checked').value
        document.getElementById('up-countries').hidden = this.upload.visibility === 'private'
        document.getElementById('up-audience').hidden = this.upload.visibility !== 'private'
      }))
      BCGeo.load().then((regions) => {
        if (this.upload.countries === null) this.upload.countries = regions.flatMap((r) => r.countries.map((c) => c.code)) // default: all
        this.picker = BCCountryPicker.mount(document.getElementById('up-countries'), {
          value: this.upload.countries,
          onChange: (v) => (this.upload.countries = v),
        })
      })
      this.mountAudience(document.getElementById('up-audience'), this.upload)
    },

    mountAudience(host, target) {
      const paint = () => {
        const chosen = (this.people || []).filter((p) => target.audience.includes(p.id))
        host.innerHTML = `
          <label class="bc-filter bc-filter--search"><span>Usuarios que podrán verlo</span>
            <input class="form-input" type="search" placeholder="Busca por nombre, email o distribuidor…" data-aud-search></label>
          <div class="bc-aud-results" data-aud-results></div>
          <div class="bc-tags">${chosen.map((p) => `<span class="bc-tag">${esc(p.name)} <button type="button" data-aud-remove="${p.id}" aria-label="Quitar ${esc(p.name)}">×</button></span>`).join('') || '<span class="bc-muted bc-small">Nadie todavía. El equipo interno siempre lo ve.</span>'}</div>`
      }
      this.loadPeople().then(paint)
      host.addEventListener('input', (e) => {
        if (!e.target.matches('[data-aud-search]')) return
        const q = norm(e.target.value).trim()
        const box = host.querySelector('[data-aud-results]')
        box.innerHTML = q.length < 2 ? '' : (this.people || [])
          .filter((p) => !target.audience.includes(p.id) && norm(`${p.name} ${p.email} ${p.distributor || ''}`).includes(q))
          .slice(0, 8)
          .map((p) => `<button type="button" class="bc-kit-hit" data-aud-add="${p.id}"><i class="fas fa-plus"></i> ${esc(p.name)} <small>${esc(p.distributor || p.email)}</small></button>`).join('') || '<span class="bc-muted bc-small">Sin resultados</span>'
      })
      host.addEventListener('click', (e) => {
        const add = e.target.closest('[data-aud-add]')
        const rm = e.target.closest('[data-aud-remove]')
        if (add) target.audience.push(Number(add.dataset.audAdd))
        else if (rm) target.audience = target.audience.filter((id) => id !== Number(rm.dataset.audRemove))
        else return
        paint()
      })
    },

    async save(assetId, value) {
      await axios.put(`/api/assets/${assetId}/targeting`, {
        visibility: value.visibility,
        countries: value.visibility === 'private' ? [] : value.countries,
        audience: value.visibility === 'private' ? value.audience : [],
      })
    },

    resetUpload() {
      this.upload = { countries: null, visibility: 'public', audience: [] }
    },
  }

  // After a single upload creates the asset, save its countries/audience.
  if (typeof api !== 'undefined' && api.createAsset) {
    const create = api.createAsset.bind(api)
    api.createAsset = async (data) => {
      const fromModal = !!document.getElementById('upload-targeting') && !(window.BCAdmin?.multi?.running)
      const result = await create(data)
      if (fromModal && result?.id) {
        try {
          await Targeting.save(result.id, Targeting.upload)
        } catch (err) {
          notify(apiError(err, 'Material subido, pero no se guardaron sus países'), 'error')
        }
        Targeting.resetUpload()
      }
      return result
    }
  }

  // ============================================================
  // Wiring into BCAdmin (admin-tools.js) and app.js
  // ============================================================
  const base = window.BCAdmin || {}
  const baseRender = base.renderPage ? base.renderPage.bind(base) : () => ''
  const baseNavigate = base.onNavigate ? base.onNavigate.bind(base) : () => {}
  Object.assign(base, {
    people: People,
    roles: Roles,
    geo: Geo,
    zone: Zone,
    targeting: Targeting,
    has,
    renderPage(page) {
      if (page === 'users') return People.render()
      if (page === 'roles') return Roles.render()
      if (page === 'geo') return Geo.render()
      if (page === 'zone') return Zone.render()
      return baseRender(page)
    },
    onNavigate(page) {
      baseNavigate(page)
      if (page === 'users') People.data = null
      if (page === 'roles') {
        Roles.data = null
        Roles.editing = null
      }
      if (page === 'geo') Geo.regions = null
      if (page === 'zone') Zone.data = null
    },
    afterRender() {
      Targeting.mountUpload()
    },
    // First page after sign-in: area managers land on their metrics.
    homePage() {
      const p = perms()
      if (p.includes('assets.manage') || p.includes('catalog.all')) return 'dashboard'
      if (p.includes('analytics.view')) return 'zone'
      if (p.includes('users.view')) return 'users'
      return 'dashboard'
    },
  })
  window.BCAdmin = base
})()
