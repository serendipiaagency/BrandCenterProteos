// Brand Center PBSerum v2 — real catalog page shell.
// Markup mirrors public/static/v2/preview.html (same design system:
// tokens.css + components.css), but every group/grid starts empty —
// public/static/v2/catalog-v2.js fills them from the real API
// (/api/public/assets, /api/public/brands, /api/public/material-types),
// the same endpoints and the same client-side auth (checkAuth/catalog_token)
// that /catalog, /brand/:brandName and /category/:categoryName already use.
// v2-only: not linked from any production page, not reachable from `main`.
import type { FC } from 'hono/jsx'

type V2CatalogPageProps = {
  brandFilter?: string
  categoryFilter?: string
}

export const V2CatalogPage: FC<V2CatalogPageProps> = ({ brandFilter, categoryFilter }) => {
  return (
    <html lang="es">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta name="robots" content="noindex, nofollow" />
        <title>Brand Center PBSerum</title>
        <link rel="icon" href="/static/v2/brand/pbserum-favicon-32.png" sizes="32x32" />
        <link rel="icon" href="/static/v2/brand/pbserum-favicon-192.png" sizes="192x192" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
        <link href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600;700&family=Schibsted+Grotesk:wght@500;600;700&display=swap" rel="stylesheet" />
        <link href="/static/v2/tokens.css?v=5" rel="stylesheet" />
        <link href="/static/v2/components.css?v=15" rel="stylesheet" />
        <style>{`
          .vc-icon { width: 1em; height: 1em; display: inline-block; vertical-align: -0.125em; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; fill: none; }
          .vc-icon--fill { fill: currentColor; stroke: none; }
          .vc-section-title { font-size: var(--font-size-lg); font-weight: var(--font-weight-bold); margin: 0 0 var(--space-4); }
        `}</style>
      </head>
      <body>
        <svg width="0" height="0" style="position:absolute;">
          <defs>
            <symbol id="icon-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></symbol>
            <symbol id="icon-heart" viewBox="0 0 24 24"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"></path></symbol>
            <symbol id="icon-download" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></symbol>
            <symbol id="icon-layers" viewBox="0 0 24 24"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></symbol>
            <symbol id="icon-tag" viewBox="0 0 24 24"><path d="M20.59 13.41 11 3.83A2 2 0 0 0 9.59 3.2L3.2 3.2a1 1 0 0 0-1 1v6.39a2 2 0 0 0 .63 1.41l9.58 9.59a2 2 0 0 0 2.83 0l6.35-6.35a2 2 0 0 0 0-2.83z"></path><circle cx="8.5" cy="8.5" r="1.5"></circle></symbol>
            <symbol id="icon-file" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></symbol>
            <symbol id="icon-archive" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="4" rx="1"></rect><path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8"></path><line x1="10" y1="12" x2="14" y2="12"></line></symbol>
            <symbol id="icon-chevron-left" viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"></polyline></symbol>
            <symbol id="icon-chevron-down" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"></polyline></symbol>
            <symbol id="icon-close" viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></symbol>
          </defs>
        </svg>

        <a class="vc-skip" href="#asset-grid">Saltar a los materiales</a>
        <header class="vc-header">
          <div class="vc-header__inner">
            <a href="/catalog-v2" class="vc-logo">
              <img src="/static/v2/brand/pbserum-logo-white.svg" alt="PBSerum" class="vc-logo__wordmark" width="148" height="26" />
              <span class="vc-logo__product">Brand Center</span>
            </a>
            <button class="vc-btn vc-btn--ghost" id="favorites-toggle" onclick="toggleFavoritesOnly()" style="background:rgba(255,255,255,.14); border-color:transparent; color:#fff; margin-left:auto;">
              <svg class="vc-icon"><use href="#icon-heart"></use></svg> Mis favoritos
            </button>
          </div>
        </header>

        <main class="vc-shell" style="padding-top: var(--space-6);">
          <div class="vc-layout">

            <aside class="vc-filters" id="filters-panel">
              <div class="vc-filters__header">
                <h2 class="vc-filters__title">
                  <svg class="vc-icon"><use href="#icon-layers"></use></svg>
                  <span class="vc-filters__title-text">Filtros</span>
                  <span class="vc-filters__count" id="result-count">— resultados</span>
                </h2>
                <button class="vc-filters__toggle" onclick="toggleFilters()" title="Contraer/expandir filtros" aria-expanded="true">
                  <svg class="vc-icon vc-filters__toggle-icon"><use href="#icon-chevron-left"></use></svg>
                  <span class="vc-filters__toggle-label">Mostrar filtros</span>
                </button>
              </div>

              <div class="vc-filters__body">
                <div class="vc-filters__search">
                  <svg class="vc-icon vc-filters__search-icon"><use href="#icon-search"></use></svg>
                  <input type="text" id="search-input" placeholder="Buscar materiales o filtros…" oninput="onSearchInput()" />
                </div>

                <div style="padding: var(--space-3) var(--space-4) 0; display:flex; justify-content:flex-end;">
                  <button class="vc-filters__clear" onclick="clearFilters()">Limpiar filtros</button>
                </div>

                <div class="vc-filter-group is-collapsed" id="group-linea">
                  <div class="vc-filter-group__label" role="button" tabindex={0} aria-expanded="false" onclick="toggleFilterGroup('group-linea')" onkeydown="if(event.key==='Enter'){toggleFilterGroup('group-linea')}">
                    <svg class="vc-icon"><use href="#icon-tag"></use></svg> Línea de producto
                    <span class="vc-filter-group__label-trailing">
                      <span class="vc-filter-group__active-badge" id="badge-linea"></span>
                      <svg class="vc-icon vc-filter-group__toggle-icon"><use href="#icon-chevron-down"></use></svg>
                    </span>
                  </div>
                  <div class="vc-filter-group__options" id="options-linea"></div>
                  <div class="vc-filter-group__no-match">Sin coincidencias en Línea de producto.</div>
                </div>

                <div class="vc-filter-group is-collapsed" id="group-categoria">
                  <div class="vc-filter-group__label" role="button" tabindex={0} aria-expanded="false" onclick="toggleFilterGroup('group-categoria')" onkeydown="if(event.key==='Enter'){toggleFilterGroup('group-categoria')}">
                    <svg class="vc-icon"><use href="#icon-layers"></use></svg> Categoría
                    <span class="vc-filter-group__label-trailing">
                      <span class="vc-filter-group__active-badge" id="badge-categoria"></span>
                      <svg class="vc-icon vc-filter-group__toggle-icon"><use href="#icon-chevron-down"></use></svg>
                    </span>
                  </div>
                  <div class="vc-filter-group__options" id="options-categoria"></div>
                  <div class="vc-filter-group__no-match">Sin coincidencias en Categoría.</div>
                </div>

                <div class="vc-filter-group is-collapsed" id="group-tipo">
                  <div class="vc-filter-group__label" role="button" tabindex={0} aria-expanded="false" onclick="toggleFilterGroup('group-tipo')" onkeydown="if(event.key==='Enter'){toggleFilterGroup('group-tipo')}">
                    <svg class="vc-icon"><use href="#icon-file"></use></svg> Tipo de archivo
                    <span class="vc-filter-group__label-trailing">
                      <span class="vc-filter-group__active-badge" id="badge-tipo"></span>
                      <svg class="vc-icon vc-filter-group__toggle-icon"><use href="#icon-chevron-down"></use></svg>
                    </span>
                  </div>
                  <div class="vc-filter-group__options" id="options-tipo"></div>
                  <div class="vc-filter-group__no-match">Sin coincidencias en Tipo de archivo.</div>
                </div>
              </div>
            </aside>

            <div>
              <h1 class="vc-section-title">Materiales</h1>

              <div class="vc-active-filters" id="active-filters"></div>

              <div class="vc-grid" id="asset-grid"></div>

              <div class="vc-scroll-sentinel" id="scroll-sentinel" style="display:none;">
                <div class="vc-spinner"></div>
                Cargando más materiales…
              </div>
            </div>
          </div>
        </main>

        <script src="https://cdn.jsdelivr.net/npm/axios@1.6.0/dist/axios.min.js"></script>
        {(brandFilter || categoryFilter) && (
          <script dangerouslySetInnerHTML={{__html: `
            ${brandFilter ? `window.BRAND_FILTER = ${JSON.stringify(brandFilter)};` : ''}
            ${categoryFilter ? `window.CATEGORY_FILTER = ${JSON.stringify(categoryFilter)};` : ''}
          `}} />
        )}
        <script src="/static/v2/catalog-v2.js?v=17"></script>
      </body>
    </html>
  )
}
