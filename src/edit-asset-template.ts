export function generateEditAssetHTML(asset: any, brands: any[], materialTypes: any[], selectedBrandIds: number[], regions: string[], allLabels: any[] = [], selectedLabelIds: number[] = [], canAddCountry = false, selectedCategoryIds: number[] = []) {
  // Escapes text placed in HTML (titles and descriptions come from users).
  const h = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[ch])
  const sizeText = asset.file_size ? (asset.file_size < 1024 * 1024 ? (asset.file_size / 1024).toFixed(1) + ' KB' : (asset.file_size / (1024 * 1024)).toFixed(1) + ' MB') : 'Tamaño desconocido'
  const created = asset.created_at ? new Date(String(asset.created_at).replace(' ', 'T') + 'Z').toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : '—'
  const visibleBrands = brands.filter((b: any) => b.active !== 0 || selectedBrandIds.includes(b.id))
  const isDraft = asset.status === 'draft'
  const LANGS: [string, string][] = [['ESP', 'Español'], ['ENG', 'Inglés'], ['POR', 'Portugués'], ['FRA', 'Francés'], ['DEU', 'Alemán'], ['ITA', 'Italiano'], ['MUL', 'Sin idioma (vale para todos)']]

  return `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex, nofollow" />
  <title>Editar · ${h(asset.title)} · Brand Center</title>
  <link rel="icon" href="/static/v2/brand/pbserum-favicon-32.png" sizes="32x32" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600;700&family=Schibsted+Grotesk:wght@500;600;700&display=swap" rel="stylesheet" />
  <script src="https://cdn.tailwindcss.com"></script>
  <link href="https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.4.0/css/all.min.css" rel="stylesheet" />
  <script src="https://cdn.jsdelivr.net/npm/axios@1.6.0/dist/axios.min.js"></script>
  <link href="/static/v2/tokens.css?v=5" rel="stylesheet" />
  <link href="/static/v2/admin-tools.css?v=8" rel="stylesheet" />
  <link href="/static/v2/edit-asset.css?v=2" rel="stylesheet" />
  <script src="/static/v2/country-picker.js?v=3"></script>
</head>
<body class="ea-body">
  <header class="ea-header">
    <a href="/admin" class="ea-brand"><img src="/static/v2/brand/pbserum-logo.svg" alt="PBSerum" width="118" height="21" /><span>Brand Center</span></a>
    <nav class="ea-crumbs" aria-label="Ruta"><a href="/admin">Biblioteca</a><i class="fas fa-chevron-right" aria-hidden="true"></i><span>Editar material</span></nav>
    <a href="/admin" class="ea-back"><i class="fas fa-arrow-left" aria-hidden="true"></i> Volver</a>
  </header>

  <form id="edit-form" class="ea-layout" novalidate>
    <div class="ea-main">
      <div class="ea-title-row">
        <h1 class="ea-h1">${h(asset.title || asset.original_filename)}</h1>
        <span class="ea-chip ${isDraft ? 'is-draft' : 'is-live'}" id="ea-status-chip">${isDraft ? 'Borrador' : 'Publicado'}</span>
      </div>
      <p class="ea-sub">ID ${asset.id} · subido el ${created}</p>

      <section class="ea-card">
        <h2 class="ea-card__title">Información</h2>
        <label class="ea-field"><span>Título</span>
          <input type="text" id="title" name="title" value="${h(asset.title)}" required class="ea-input" />
        </label>
        <label class="ea-field"><span>Descripción <small>Ayuda a encontrarlo en el buscador</small></span>
          <textarea id="description" name="description" rows="4" class="ea-input">${h(asset.description)}</textarea>
        </label>
      </section>

      <section class="ea-card">
        <h2 class="ea-card__title">Clasificación</h2>
        <div class="ea-grid-2">
          <label class="ea-field"><span>Idioma</span>
            <select id="language" name="language" class="ea-input">
              ${LANGS.map(([v, l]) => `<option value="${v}" ${asset.language === v ? 'selected' : ''}>${l}</option>`).join('')}
            </select>
          </label>
          <label class="ea-field"><span>Regulatorio</span>
            <select id="regulatory" name="regulatory" class="ea-input">
              ${['GLOBAL', 'EU', 'FDA', 'COFEPRIS'].map((v) => `<option value="${v}" ${asset.regulatory === v ? 'selected' : ''}>${v}</option>`).join('')}
            </select>
          </label>
        </div>
        <fieldset class="ea-field ea-fieldset">
          <legend>Categorías <small>Marca todas en las que el distribuidor podría buscarlo. La primera marcada es la principal.</small></legend>
          <div class="ea-checks">
            ${materialTypes.map((t: any) => `<label class="ea-check"><input type="checkbox" name="category_checkbox" value="${t.id}" ${(selectedCategoryIds.length ? selectedCategoryIds : asset.material_type_id ? [Number(asset.material_type_id)] : []).includes(Number(t.id)) ? 'checked' : ''} /> <span>${h(t.display_name_es || t.display_name_en)}</span></label>`).join('')}
          </div>
        </fieldset>
        <fieldset class="ea-field ea-fieldset">
          <legend>Líneas de producto</legend>
          <div class="ea-checks">
            ${visibleBrands.map((brand: any) => `
              <label class="ea-check"><input type="checkbox" name="brand_checkbox" value="${brand.id}" ${selectedBrandIds.includes(brand.id) ? 'checked' : ''} />
                <span>${h(brand.display_name)}${brand.active === 0 ? ' <small>(desactivada)</small>' : ''}</span></label>`).join('')}
          </div>
        </fieldset>
        <fieldset class="ea-field ea-fieldset">
          <legend>Etiquetas</legend>
          ${allLabels.length === 0 ? '<p class="ea-muted">No hay etiquetas creadas. Puedes crearlas en Etiquetas.</p>' : `
          <div class="ea-labels">
            ${allLabels.map((label: any) => `
              <label class="ea-label"><input type="checkbox" name="label_ids" value="${label.id}" ${selectedLabelIds.includes(label.id) ? 'checked' : ''} />
                <span style="--c:${h(label.color)};--t:${h(label.text_color)}"><i class="fas fa-tag" aria-hidden="true"></i> ${h(label.name)}</span></label>`).join('')}
          </div>`}
        </fieldset>
      </section>

      <section class="ea-card">
        <h2 class="ea-card__title">Países y visibilidad</h2>
        <select id="regions" name="regions" multiple hidden></select>
        <input type="hidden" id="country" name="country" value="" />
        <div id="edit-targeting" class="bc-upload-targeting">Cargando…</div>
      </section>
    </div>

    <aside class="ea-side">
      <section class="ea-card">
        <h2 class="ea-card__title">Vista previa</h2>
        <div class="ea-preview">
          ${asset.thumbnail_url ? `<img src="${h(asset.thumbnail_url)}" alt="Miniatura actual" />` : '<div class="ea-preview__empty"><i class="fas fa-image" aria-hidden="true"></i><span>Sin miniatura</span></div>'}
        </div>
        <div id="thumbnail-preview" class="hidden ea-newthumb">
          <p class="ea-muted">Nueva imagen (se guarda al pulsar Guardar):</p>
          <img id="thumbnail-image" alt="Nueva miniatura" />
        </div>
        <input type="file" id="thumbnail" accept="image/jpeg,image/png,image/webp" class="hidden" />
        <div class="ea-row">
          <button type="button" class="ea-btn" onclick="document.getElementById('thumbnail').click()"><i class="fas fa-image" aria-hidden="true"></i> ${asset.thumbnail_url ? 'Cambiar' : 'Subir imagen'}</button>
          ${asset.thumbnail_url ? '<button type="button" class="ea-btn ea-btn--quiet" onclick="deleteThumbnail()"><i class="fas fa-trash" aria-hidden="true"></i> Quitar</button>' : ''}
        </div>
        <p class="ea-hint">JPG, PNG o WebP, máx. 500 KB. Ideal 4:3.</p>
      </section>

      <section class="ea-card">
        <h2 class="ea-card__title">Archivo</h2>
        <div class="ea-file">
          <i class="fas fa-file" aria-hidden="true"></i>
          <div><strong title="${h(asset.original_filename)}">${h(asset.original_filename)}</strong><small>${sizeText}${asset.file_type ? ' · ' + h(String(asset.file_type).split('/').pop()) : ''}</small></div>
          <a href="${h(asset.file_url)}" target="_blank" rel="noopener" class="ea-iconbtn" title="Abrir el archivo" aria-label="Abrir el archivo"><i class="fas fa-arrow-up-right-from-square"></i></a>
        </div>
        <div id="new-file-info" class="hidden ea-newfile">
          <i class="fas fa-circle-check" aria-hidden="true"></i>
          <div><strong id="new-file-name"></strong><small id="new-file-meta"></small><small>Se cambia al pulsar Guardar.</small></div>
        </div>
        <div id="file-upload-progress" class="hidden ea-progress">
          <span id="file-upload-status">Subiendo archivo…</span>
          <div class="ea-progress__track"><div id="file-upload-bar" style="width:0%"></div></div>
        </div>
        <input type="file" id="replace-file-input" class="hidden" />
        <button type="button" class="ea-btn" onclick="document.getElementById('replace-file-input').click()"><i class="fas fa-arrow-right-arrow-left" aria-hidden="true"></i> Reemplazar archivo</button>
      </section>

      <section class="ea-card ea-card--sticky">
        <h2 class="ea-card__title">Estado</h2>
        <label class="ea-field"><span class="ea-sr">Estado</span>
          <select id="status" name="status" class="ea-input" onchange="var c=document.getElementById('ea-status-chip');c.textContent=this.value==='draft'?'Borrador':'Publicado';c.className='ea-chip '+(this.value==='draft'?'is-draft':'is-live')">
            <option value="published" ${!isDraft ? 'selected' : ''}>Publicado: lo ven los distribuidores</option>
            <option value="draft" ${isDraft ? 'selected' : ''}>Borrador: solo el equipo interno</option>
          </select>
        </label>
        <button type="submit" class="ea-btn ea-btn--primary"><i class="fas fa-floppy-disk" aria-hidden="true"></i> Guardar cambios</button>
        <div class="ea-row">
          <a href="/admin" class="ea-btn ea-btn--quiet">Cancelar</a>
          <a href="/catalog-v2?asset=${asset.id}" target="_blank" rel="noopener" class="ea-btn ea-btn--quiet"><i class="fas fa-eye" aria-hidden="true"></i> Ver en el catálogo</a>
        </div>
        <div id="message" class="hidden ea-message"></div>
      </section>
    </aside>
  </form>

  <script>
    // ── File replacement ──────────────────────────────────────────
    let pendingFileReplacement = null;

    function formatBytes(bytes) {
      if (!bytes) return 'Tamaño desconocido';
      if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
      return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    }

    document.getElementById('replace-file-input').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;

      const progressEl = document.getElementById('file-upload-progress');
      const statusEl  = document.getElementById('file-upload-status');
      const barEl     = document.getElementById('file-upload-bar');
      const newInfoEl = document.getElementById('new-file-info');

      progressEl.classList.remove('hidden');
      newInfoEl.classList.add('hidden');
      barEl.style.width = '5%';
      barEl.className = '';
      statusEl.textContent = 'Subiendo archivo...';

      // Files above this size go through R2 multipart upload (chunked),
      // otherwise a single large POST hits the platform's request body
      // size limit and fails with 413.
      var MAX_SIZE_SIMPLE = 80 * 1024 * 1024; // 80 MB
      var CHUNK_SIZE = 50 * 1024 * 1024; // 50 MB per chunk

      try {
        var uploadResult;

        if (file.size < MAX_SIZE_SIMPLE) {
          const formData = new FormData();
          formData.append('file', file);

          const response = await axios.post('/api/upload', formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
            onUploadProgress: (ev) => {
              const pct = ev.total ? Math.round((ev.loaded / ev.total) * 90) + 5 : 50;
              barEl.style.width = pct + '%';
            }
          });

          uploadResult = {
            filename: response.data.filename,
            fileUrl: response.data.fileUrl,
            fileType: response.data.fileType
          };
        } else {
          const totalChunks = Math.ceil(file.size / CHUNK_SIZE);
          statusEl.textContent = 'Subiendo archivo grande (' + totalChunks + ' partes)...';

          const startResponse = await axios.post('/api/upload/start-multipart', {
            filename: file.name,
            contentType: file.type
          });
          const uploadId = startResponse.data.uploadId;
          const key = startResponse.data.key;

          const uploadedParts = [];
          try {
            for (let partNumber = 1; partNumber <= totalChunks; partNumber++) {
              const start = (partNumber - 1) * CHUNK_SIZE;
              const end = Math.min(start + CHUNK_SIZE, file.size);
              const chunk = file.slice(start, end);

              const chunkFormData = new FormData();
              chunkFormData.append('chunk', chunk);
              chunkFormData.append('key', key);
              chunkFormData.append('uploadId', uploadId);
              chunkFormData.append('partNumber', partNumber.toString());

              const chunkResponse = await axios.post('/api/upload/chunk', chunkFormData, {
                headers: { 'Content-Type': 'multipart/form-data' }
              });

              uploadedParts.push({ partNumber: partNumber, etag: chunkResponse.data.etag });

              const pct = Math.round((partNumber / totalChunks) * 90) + 5;
              barEl.style.width = pct + '%';
              statusEl.textContent = 'Subiendo parte ' + partNumber + ' de ' + totalChunks + '...';
            }
          } catch (chunkError) {
            try {
              await axios.post('/api/upload/abort-multipart', { key: key, uploadId: uploadId });
            } catch (abortError) {
              console.error('Failed to abort multipart upload:', abortError);
            }
            throw chunkError;
          }

          const completeResponse = await axios.post('/api/upload/complete-multipart', {
            key: key,
            uploadId: uploadId,
            parts: uploadedParts
          });

          uploadResult = {
            filename: completeResponse.data.filename,
            fileUrl: completeResponse.data.fileUrl,
            fileType: file.type
          };
        }

        barEl.style.width = '100%';
        statusEl.textContent = 'Archivo listo: se guarda al pulsar «Guardar cambios».';

        pendingFileReplacement = {
          filename: uploadResult.filename,
          file_url: uploadResult.fileUrl,
          original_filename: file.name,
          file_size: file.size,
          file_type: uploadResult.fileType,
          old_filename: '${asset.filename}'
        };

        document.getElementById('new-file-name').textContent = file.name;
        document.getElementById('new-file-meta').textContent = formatBytes(file.size) + (uploadResult.fileType ? ' · ' + uploadResult.fileType.toUpperCase() : '');
        newInfoEl.classList.remove('hidden');

        setTimeout(() => progressEl.classList.add('hidden'), 2000);

      } catch (err) {
        console.error('❌ File upload error:', err);
        barEl.className = 'is-error';
        barEl.style.width = '100%';
        statusEl.textContent = 'Error: ' + (err.response?.data?.error || err.message);
      }
    });
    // ─────────────────────────────────────────────────────────────

    // Thumbnail preview
    document.getElementById('thumbnail').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) {
        // Validate file size (500KB)
        if (file.size > 500 * 1024) {
          alert('El archivo es demasiado grande. Máximo 500 KB');
          e.target.value = '';
          return;
        }
        
        // Show preview
        const reader = new FileReader();
        reader.onload = (event) => {
          document.getElementById('thumbnail-image').src = event.target.result;
          document.getElementById('thumbnail-preview').classList.remove('hidden');
        };
        reader.readAsDataURL(file);
      }
    });
    
    // Delete thumbnail function
    window.deleteThumbnail = async function() {
      if (!confirm('¿Estás seguro de que quieres eliminar la imagen destacada?')) {
        return;
      }
      
      try {
        console.log('🗑️ Deleting thumbnail for asset ${asset.id}');
        
        const response = await axios.delete('/api/assets/${asset.id}/thumbnail');
        console.log('✅ Thumbnail deleted:', response.data);
        
        // Show success message
        alert('Imagen destacada eliminada exitosamente');
        
        // Reload page to show updated state
        window.location.reload();
      } catch (error) {
        console.error('❌ Delete error:', error);
        alert('Error al eliminar la imagen: ' + (error.response?.data?.error || error.message));
      }
    };
    
    // ---- Países y visibilidad ----
    const targeting = { countries: [], visibility: 'public', audience: [] };
    let people = [];
    const escT = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
    function paintAudience() {
      const host = document.getElementById('edit-audience');
      const chosen = people.filter((p) => targeting.audience.includes(p.id));
      host.querySelector('[data-chosen]').innerHTML = chosen.map((p) => '<span class="bc-tag">' + escT(p.name) + ' <button type="button" data-rm="' + p.id + '" aria-label="Quitar">×</button></span>').join('') || '<span class="bc-small" style="color:#5b6675">Nadie todavía. El equipo interno siempre lo ve.</span>';
    }
    (async () => {
      const host = document.getElementById('edit-targeting');
      try {
        const [t, p] = await Promise.all([
          axios.get('/api/assets/${asset.id}/targeting'),
          axios.get('/api/people').catch(() => ({ data: { people: [] } })),
        ]);
        Object.assign(targeting, { countries: t.data.countries, visibility: t.data.visibility, audience: t.data.audience.map((u) => u.id) });
        people = p.data.people.filter((x) => x.active);
      } catch (err) {
        host.textContent = 'No se pudieron cargar los países de este material.';
        return;
      }
      host.innerHTML = '<div class="bc-vis" role="radiogroup" aria-label="Visibilidad">'
        + '<label><input type="radio" name="vis" value="public"' + (targeting.visibility !== 'private' ? ' checked' : '') + '> Por países</label>'
        + '<label><input type="radio" name="vis" value="private"' + (targeting.visibility === 'private' ? ' checked' : '') + '> Privado (solo usuarios concretos)</label></div>'
        + '<div id="edit-countries"' + (targeting.visibility === 'private' ? ' hidden' : '') + '></div>'
        + '<div id="edit-audience"' + (targeting.visibility === 'private' ? '' : ' hidden') + '>'
        + '<input type="search" class="w-full px-4 py-2 border border-gray-300 rounded-lg" placeholder="Busca usuarios por nombre, email o distribuidor…" data-search>'
        + '<div class="bc-aud-results" data-results></div><div class="bc-tags" data-chosen></div></div>';
      if (!targeting.countries.length) {
        const regions = await BCGeo.load();
        targeting.countries = regions.flatMap((r) => r.countries.map((c) => c.code));
      }
      BCCountryPicker.mount(document.getElementById('edit-countries'), { value: targeting.countries, canAdd: ${canAddCountry ? 'true' : 'false'}, onChange: (v) => (targeting.countries = v) });
      paintAudience();
      host.querySelectorAll('input[name="vis"]').forEach((r) => r.addEventListener('change', () => {
        targeting.visibility = host.querySelector('input[name="vis"]:checked').value;
        document.getElementById('edit-countries').hidden = targeting.visibility === 'private';
        document.getElementById('edit-audience').hidden = targeting.visibility !== 'private';
      }));
      const aud = document.getElementById('edit-audience');
      aud.addEventListener('input', (ev) => {
        if (!ev.target.matches('[data-search]')) return;
        const q = ev.target.value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
        aud.querySelector('[data-results]').innerHTML = q.length < 2 ? '' : people
          .filter((p) => !targeting.audience.includes(p.id) && (p.name + ' ' + p.email + ' ' + (p.distributor || '')).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q))
          .slice(0, 8).map((p) => '<button type="button" class="bc-kit-hit" data-add="' + p.id + '">+ ' + escT(p.name) + ' <small>' + escT(p.distributor || p.email) + '</small></button>').join('');
      });
      aud.addEventListener('click', (ev) => {
        const add = ev.target.closest('[data-add]');
        const rm = ev.target.closest('[data-rm]');
        if (add) targeting.audience.push(Number(add.dataset.add));
        else if (rm) targeting.audience = targeting.audience.filter((id) => id !== Number(rm.dataset.rm));
        else return;
        paintAudience();
      });
    })();

    document.getElementById('edit-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      
      const title = document.getElementById('title').value.trim();
      const description = document.getElementById('description').value.trim();
      
      const brand_ids = Array.from(document.querySelectorAll('input[name="brand_checkbox"]:checked')).map(el => parseInt(el.value));
      
      // Keep the current main category first, then the rest in list order.
      const checkedCats = Array.from(document.querySelectorAll('input[name="category_checkbox"]:checked')).map(el => parseInt(el.value));
      const mainCat = ${Number(asset.material_type_id) || 0};
      const material_type_ids = checkedCats.includes(mainCat) ? [mainCat, ...checkedCats.filter(id => id !== mainCat)] : checkedCats;
      
      const regionsSelect = document.getElementById('regions');
      const regions = Array.from(regionsSelect.selectedOptions).map(opt => opt.value);
      
      const country = document.getElementById('country').value.trim() || null;
      const regulatory = document.getElementById('regulatory').value;
      const language = document.getElementById('language').value;
      const status = document.getElementById('status').value;

      const labelCheckboxes = document.querySelectorAll('input[name="label_ids"]:checked');
      const label_ids = Array.from(labelCheckboxes).map(cb => parseInt(cb.value));

      const updateData = {
        title: title || 'Untitled',
        description: description || null,
        brand_ids: brand_ids,
        material_type_ids: material_type_ids,
        regions: regions,
        country: country,
        regulatory: regulatory,
        language: language,
        status: status
      };
      
      console.log('📦 Sending update:', updateData);
      
      // Disable submit button
      const submitBtn = e.target.querySelector('button[type="submit"]');
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Guardando…';
      
      try {
        const [response] = await Promise.all([
          axios.put('/api/assets/${asset.id}', updateData),
          axios.put('/api/assets/${asset.id}/labels', { label_ids })
        ]);
        console.log('✅ Update response:', response.data);

        // Countries / private audience (after the main update, which also
        // writes the classic region field).
        try {
          await axios.put('/api/assets/${asset.id}/targeting', {
            visibility: targeting.visibility,
            countries: targeting.visibility === 'private' ? [] : targeting.countries,
            audience: targeting.visibility === 'private' ? targeting.audience : [],
          });
        } catch (targetError) {
          alert('Material guardado, pero no sus países: ' + (targetError.response?.data?.error || targetError.message));
        }

        // Replace main file if a new one was uploaded
        if (pendingFileReplacement) {
          try {
            submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Actualizando archivo...';
            await axios.put('/api/assets/${asset.id}/file', pendingFileReplacement);
            console.log('✅ File replaced successfully');
          } catch (fileError) {
            console.error('❌ File replace error:', fileError);
            alert('Error al actualizar el archivo: ' + (fileError.response?.data?.error || fileError.message));
          }
        }

        // Upload thumbnail if selected
        const thumbnailFile = document.getElementById('thumbnail').files[0];
        if (thumbnailFile) {
          try {
            submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Subiendo imagen...';
            
            const formData = new FormData();
            formData.append('thumbnail', thumbnailFile);
            
            console.log('📤 Uploading thumbnail:', {
              name: thumbnailFile.name,
              type: thumbnailFile.type,
              size: thumbnailFile.size
            });
            
            const thumbnailResponse = await axios.post('/api/assets/${asset.id}/thumbnail', formData, {
              headers: {
                'Content-Type': 'multipart/form-data'
              }
            });
            
            console.log('✅ Thumbnail response:', thumbnailResponse.data);
          } catch (thumbnailError) {
            console.error('❌ Thumbnail upload error:', thumbnailError);
            console.error('❌ Error details:', thumbnailError.response?.data);
            
            // Show error but don't stop the process
            alert('Error al subir la imagen destacada: ' + (thumbnailError.response?.data?.error || thumbnailError.message));
          }
        }
        
        // Show success message
        const msg = document.getElementById('message');
        msg.className = 'ea-message is-ok';
        msg.innerHTML = '<i class="fas fa-circle-check"></i><div><strong>Cambios guardados</strong><span>Volviendo a la biblioteca…</span></div>';
        msg.classList.remove('hidden');
        
        // Re-enable button with success state
        submitBtn.disabled = false;
        submitBtn.className = 'ea-btn ea-btn--primary is-done';
        submitBtn.innerHTML = '<i class="fas fa-check"></i> Guardado';
        
        // Redirect after 2 seconds
        setTimeout(() => {
          window.location.href = '/admin';
        }, 2000);
        
      } catch (error) {
        console.error('❌ Update error:', error);
        
        // Show error message
        const msg = document.getElementById('message');
        msg.className = 'ea-message is-error';
        msg.innerHTML = '<i class="fas fa-circle-exclamation"></i><div><strong>No se pudo guardar</strong><span></span></div>';
        msg.querySelector('span').textContent = error.response?.data?.error || error.response?.data?.message || error.message;
        msg.classList.remove('hidden');
        
        // Re-enable button
        submitBtn.disabled = false;
        submitBtn.className = 'ea-btn ea-btn--primary';
        submitBtn.innerHTML = '<i class="fas fa-floppy-disk"></i> Guardar cambios';
      }
    });
  </script>
</body>
</html>
  `
}
