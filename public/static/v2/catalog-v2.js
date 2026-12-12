// ============================================
// Brand Center PBSerum v2 — Catalog, wired to the real backend.
// Same endpoints, same auth/token scheme as public/static/catalog.js
// (checkAuth/catalog_token, /api/public/*, trackDownload) — this file
// only replaces the front end, not the API or the access-control logic.
//
// Header (language, favourites, downloads, quick access/account menu),
// a hero with the main search box (autocomplete), rails (popular this
// month, recently viewed, your downloads), the filter panel (product
// line, category, file kind, content language), sort + grid/list,
// shareable URL state, a quick-look drawer, a ⌘K/Ctrl+K palette.
// Interface in Spanish or English (header switch, remembered).
// ============================================

const NEW_WINDOW_DAYS = 14
const PAGE_SIZE = 12
const SORT_IDS = ['relevance', 'recent', 'oldest', 'az', 'size']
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

// ============================================
// Interface language (ES/EN). Category names come from the database in
// both languages (material_types.display_name_es / display_name_en).
// ============================================
const plural = (n, one, many) => (n === 1 ? one : many)
// The signed-in user (or, during "Ver como usuario", the viewed one).
function currentUser() {
  return state.viewAs ? state.viewAs.user : readJson('catalog_user', {})
}
const I18N = {
  es: {
    dateLocale: 'es-ES',
    sort_relevance: 'Relevancia',
    sort_recent: 'Más recientes',
    sort_oldest: 'Más antiguos',
    sort_az: 'Nombre (A–Z)',
    sort_size: 'Tamaño (mayor primero)',
    favorites: 'Mis favoritos',
    downloads: 'Mis descargas',
    quickAccess: 'Accesos rápidos',
    languageSwitch: 'Idioma de la interfaz',
    role_admin: 'Administrador',
    role_marketing: 'Marketing',
    role_distributor: 'Distribuidor',
    role_agency: 'Agencia',
    menuNews: (n) => `Novedades${n ? ` · ${n} en ${NEW_WINDOW_DAYS} días` : ''}`,
    menuQuickSearch: 'Búsqueda rápida',
    menuPassword: 'Cambiar contraseña',
    help: 'Ayuda',
    menuHelp: 'Ayuda y guía de uso',
    menuAdmin: 'Panel de administración',
    menuLogout: 'Cerrar sesión',
    hello: (name) => (name ? `Hola, ${name}` : 'Hola'),
    heroSubtitle: (n, lines) => `Tienes acceso a <strong>${n} ${plural(n, 'material', 'materiales')}</strong> de <strong>${lines} ${plural(lines, 'línea', 'líneas')} de producto</strong>.`,
    heroTry: 'Prueba:',
    searchPlaceholder: 'Busca por nombre, línea, formato…',
    loadError: 'No se pudo cargar el catálogo. Comprueba tu conexión e inténtalo de nuevo.',
    retry: 'Reintentar',
    popularMonth: (m) => `Lo más descargado en ${m}`,
    popular30: 'Lo más descargado en los últimos 30 días',
    recentViews: 'Vistos recientemente',
    yourDownloads: 'Tus descargas',
    nDownloads: (n) => `${n} ${plural(n, 'descarga', 'descargas')}`,
    viewedWhen: (r) => `Visto ${r}`,
    downloadedWhen: (r, times) => `Descargado ${r}${times > 1 ? ` · ${times} veces` : ''}`,
    today: 'hoy',
    yesterday: 'ayer',
    daysAgo: (n) => `hace ${n} días`,
    weeksAgo: (n) => `hace ${n} ${plural(n, 'semana', 'semanas')}`,
    onDate: (d) => `el ${d}`,
    scrollLeft: 'Desplazar a la izquierda',
    scrollRight: 'Desplazar a la derecha',
    sortLabel: 'Ordenar',
    viewType: 'Tipo de vista',
    gridView: 'Vista en cuadrícula',
    listView: 'Vista en lista',
    shareView: 'Compartir vista',
    shareViewTitle: 'Copia un enlace con estos filtros',
    noneMatch: 'Ningún material coincide',
    showing: (shown, total) => `Mostrando <strong>${shown}</strong> de <strong>${total}</strong> materiales`,
    totalMaterials: (n) => `<strong>${n}</strong> ${plural(n, 'material', 'materiales')}`,
    forQuery: (q) => ` para «${q}»`,
    filters: 'Filtros',
    results: (n) => `${n} ${plural(n, 'resultado', 'resultados')}`,
    showFilters: (n) => (n ? `Mostrar filtros (${n})` : 'Mostrar filtros'),
    toggleFilters: 'Contraer/expandir filtros',
    clearFilters: 'Limpiar filtros',
    group_linea: 'Línea de producto',
    group_categoria: 'Categoría',
    group_tipo: 'Tipo de archivo',
    group_idioma: 'Idioma',
    noMatchIn: (g) => `Sin coincidencias en ${g}.`,
    noneInGroup: 'No hay materiales accesibles en este grupo.',
    removeFilter: 'Quitar filtro',
    onlyNew: 'Solo novedades',
    onlyFavs: 'Solo favoritos',
    onlyDownloads: 'Solo mis descargas',
    clearAll: 'Limpiar todo',
    noFavsYet: 'Aún no tienes favoritos. Pulsa el corazón de cualquier material para guardarlo aquí.',
    noDownloadsYet: 'Aún no has descargado ningún material.',
    noResultsFor: (q, withFilters) => `No hay materiales para «${q}»${withFilters ? ' con los filtros aplicados' : ''}.`,
    noResults: 'No se encontraron materiales con estos filtros.',
    didYouMean: (btn) => `¿Quizás querías decir ${btn}?`,
    searchEverywhere: 'Buscar en todo el catálogo',
    similarTitle: 'Materiales que se parecen a tu búsqueda',
    zipInside: '¿Qué hay dentro?',
    zipSummary: (n, size) => `${n} ${n === 1 ? 'archivo' : 'archivos'} · ${size} sin comprimir`,
    zipTruncated: 'se muestran los primeros',
    zipRoot: 'Carpeta principal',
    zipEmpty: 'El ZIP está vacío.',
    zipUnreadable: 'No se ha podido leer el contenido de este ZIP. Puedes descargarlo igualmente.',
    skipToMaterials: 'Saltar a los materiales',
    newBadge: 'Nuevo',
    quickLook: 'Vista rápida',
    quickLookAria: (title) => `Vista rápida: ${title}`,
    favorite: 'Favorito',
    download: 'Descargar',
    downloadAria: (title) => `Descargar ${title}`,
    endOfList: 'Has llegado al final — no hay más materiales que coincidan con estos filtros.',
    loadingMore: 'Cargando más materiales…',
    prevMaterial: 'Material anterior',
    nextMaterial: 'Material siguiente',
    prevTitle: 'Anterior (←)',
    nextTitle: 'Siguiente (→)',
    closeTitle: 'Cerrar (Esc)',
    closeQuickLook: 'Cerrar vista rápida',
    position: (i, n) => `${i} de ${n}`,
    noPreview: (kind, ext) => `${kind} (${ext}) · sin vista previa, descárgalo para abrirlo`,
    pdfPreview: 'Vista previa del PDF',
    copyLink: 'Copiar enlace',
    open: 'Abrir',
    metaLine: 'Línea de producto',
    metaCategory: 'Categoría',
    metaFormat: 'Formato',
    metaLanguage: 'Idioma',
    metaPublished: 'Publicado',
    metaFile: 'Archivo',
    seeAllOf: (n) => `Ver todo de ${n}`,
    seeCategory: 'Ver toda la categoría',
    related: 'Materiales relacionados',
    quickSearch: 'Búsqueda rápida',
    palettePlaceholder: 'Busca materiales, líneas, categorías o formatos…',
    paletteNav: 'navegar',
    paletteOpen: 'abrir',
    paletteClose: 'cerrar',
    paletteQuick: 'Accesos rápidos',
    paletteNews: (n) => `Novedades de los últimos ${n} días`,
    nMaterials: (n) => `${n} ${plural(n, 'material', 'materiales')}`,
    nSaved: (n) => `${n} ${plural(n, 'guardado', 'guardados')}`,
    nDownloaded: (n) => `${n} ${plural(n, 'descargado', 'descargados')}`,
    recentUploads: 'Subidos recientemente',
    paletteGroup_brand: 'Líneas de producto',
    paletteGroup_mt: 'Categorías',
    paletteGroup_ft: 'Tipos de archivo',
    paletteGroup_lang: 'Idiomas',
    materials: 'Materiales',
    apply: 'Aplicar',
    nothingMatches: (q) => `Nada coincide con “${q}”.`,
    tryHint: 'Prueba con el nombre de una línea, una categoría o un formato (p. ej. “pdf”).',
    recentSearches: 'Búsquedas recientes',
    exploreCategory: 'Explora por categoría',
    suggestions: 'Sugerencias',
    filterBy: 'Filtrar por',
    seeResults: (n, q) => (n === 1 ? `Ver el resultado de «${q}»` : `Ver los ${n} resultados de «${q}»`),
    noResultsShort: (q) => `Sin resultados para «${q}»`,
    removeRecent: 'Quitar de recientes',
    suggestAria: 'Sugerencias de búsqueda',
    kindLabel_brand: 'Línea',
    kindLabel_mt: 'Categoría',
    kindLabel_ft: 'Tipo',
    kindLabel_lang: 'Idioma',
    removedFav: 'Quitado de favoritos',
    savedFav: 'Guardado en favoritos',
    viewLinkCopied: 'Enlace copiado: quien lo abra verá esta misma vista filtrada.',
    copyFailedAddress: 'No se pudo copiar. Copia la dirección de la barra del navegador.',
    assetLinkCopied: 'Enlace al material copiado',
    assetLinkFailed: 'No se pudo copiar el enlace',
    backToTop: 'Volver arriba',
    summaryAria: 'Resumen',
    privateBadge: 'Privado',
    viewAsBanner: (name, by) => `Estás viendo el catálogo como <strong>${name}</strong> (solo lectura). Lo has abierto tú, ${by}.`,
    viewAsExit: 'Salir de esta vista',
    readOnlyViewAs: 'Solo lectura mientras ves como otro usuario',
    sinceLastVisit: (n) => `Nuevo desde tu última visita · ${n}`,
    kitsRail: 'Kits de marketing',
    kitCount: (n) => `${n} ${plural(n, 'material', 'materiales')}`,
    kitLabel: 'Kit',
    kitDownload: (size) => `Descargar kit (ZIP${size ? ` · ${size}` : ''})`,
    kitCopyLink: 'Copiar enlace',
    kitLinkCopied: 'Enlace del kit copiado',
    kitExit: 'Salir del kit',
    kitNotFound: 'Este kit no existe o no incluye materiales de tus líneas.',
    onlyKit: (name) => `Kit: ${name}`,
    select: 'Seleccionar',
    selectTitle: 'Selecciona varios materiales para descargarlos juntos en un ZIP',
    selectAria: (title) => `Seleccionar ${title}`,
    selectedN: (n, size) => (n ? `${n} ${plural(n, 'seleccionado', 'seleccionados')}${size ? ` · ${size}` : ''}` : 'Toca los materiales que quieras descargar juntos'),
    selectAllVisible: (n) => `Seleccionar los ${n}`,
    clearSelection: 'Quitar selección',
    exitSelect: 'Salir de la selección',
    selectionBar: 'Materiales seleccionados',
    downloadZip: 'Descargar ZIP',
    zipPreparing: (i, n) => `Preparando ZIP… ${i} de ${n}`,
    zipCompressing: 'Creando el archivo ZIP…',
    zipReady: 'ZIP descargado',
    zipTooBig: (max) => `La selección supera ${max}. Selecciona menos materiales o descarga los más pesados por separado.`,
    zipFailed: (n) => `ZIP descargado. ${n} ${plural(n, 'archivo no se pudo añadir', 'archivos no se pudieron añadir')}.`,
    zipError: 'No se pudo crear el ZIP. Inténtalo de nuevo.',
    saveAsKit: 'Guardar como kit',
    kitNamePrompt: 'Nombre del kit (lo verán los distribuidores):',
    kitSaved: 'Kit guardado. Enlace copiado al portapapeles.',
    kitSaveFailed: 'No se pudo guardar el kit',
    digestOn: 'Resumen de novedades por email: sí',
    digestOff: 'Resumen de novedades por email: no',
    digestSaved: (on) => (on ? 'Recibirás el resumen de novedades por email' : 'Ya no recibirás el resumen de novedades'),
    favSyncFailed: 'No se pudo guardar el favorito en tu cuenta',
  },
  en: {
    dateLocale: 'en-GB',
    sort_relevance: 'Relevance',
    sort_recent: 'Newest',
    sort_oldest: 'Oldest',
    sort_az: 'Name (A–Z)',
    sort_size: 'Size (largest first)',
    favorites: 'My favourites',
    downloads: 'My downloads',
    quickAccess: 'Quick access',
    languageSwitch: 'Interface language',
    role_admin: 'Administrator',
    role_marketing: 'Marketing',
    role_distributor: 'Distributor',
    role_agency: 'Agency',
    menuNews: (n) => `What's new${n ? ` · ${n} in ${NEW_WINDOW_DAYS} days` : ''}`,
    menuQuickSearch: 'Quick search',
    menuPassword: 'Change password',
    help: 'Help',
    menuHelp: 'Help and user guide',
    menuAdmin: 'Admin panel',
    menuLogout: 'Sign out',
    hello: (name) => (name ? `Hi, ${name}` : 'Hi'),
    heroSubtitle: (n, lines) => `You have access to <strong>${n} ${plural(n, 'material', 'materials')}</strong> across <strong>${lines} product ${plural(lines, 'line', 'lines')}</strong>.`,
    heroTry: 'Try:',
    searchPlaceholder: 'Search by name, line, format…',
    loadError: "The catalogue couldn't be loaded. Check your connection and try again.",
    retry: 'Try again',
    popularMonth: (m) => `Most downloaded in ${m}`,
    popular30: 'Most downloaded in the last 30 days',
    recentViews: 'Recently viewed',
    yourDownloads: 'Your downloads',
    nDownloads: (n) => `${n} ${plural(n, 'download', 'downloads')}`,
    viewedWhen: (r) => `Viewed ${r}`,
    downloadedWhen: (r, times) => `Downloaded ${r}${times > 1 ? ` · ${times} times` : ''}`,
    today: 'today',
    yesterday: 'yesterday',
    daysAgo: (n) => `${n} days ago`,
    weeksAgo: (n) => `${n} ${plural(n, 'week', 'weeks')} ago`,
    onDate: (d) => `on ${d}`,
    scrollLeft: 'Scroll left',
    scrollRight: 'Scroll right',
    sortLabel: 'Sort',
    viewType: 'View',
    gridView: 'Grid view',
    listView: 'List view',
    shareView: 'Share view',
    shareViewTitle: 'Copy a link with these filters',
    noneMatch: 'No materials match',
    showing: (shown, total) => `Showing <strong>${shown}</strong> of <strong>${total}</strong> materials`,
    totalMaterials: (n) => `<strong>${n}</strong> ${plural(n, 'material', 'materials')}`,
    forQuery: (q) => ` for “${q}”`,
    filters: 'Filters',
    results: (n) => `${n} ${plural(n, 'result', 'results')}`,
    showFilters: (n) => (n ? `Show filters (${n})` : 'Show filters'),
    toggleFilters: 'Collapse/expand filters',
    clearFilters: 'Clear filters',
    group_linea: 'Product line',
    group_categoria: 'Category',
    group_tipo: 'File type',
    group_idioma: 'Language',
    noMatchIn: (g) => `No matches in ${g}.`,
    noneInGroup: 'No accessible materials in this group.',
    removeFilter: 'Remove filter',
    onlyNew: "Only what's new",
    onlyFavs: 'Only favourites',
    onlyDownloads: 'Only my downloads',
    clearAll: 'Clear all',
    noFavsYet: "You don't have favourites yet. Tap the heart on any material to save it here.",
    noDownloadsYet: "You haven't downloaded any materials yet.",
    noResultsFor: (q, withFilters) => `No materials for “${q}”${withFilters ? ' with the current filters' : ''}.`,
    noResults: 'No materials match these filters.',
    didYouMean: (btn) => `Did you mean ${btn}?`,
    searchEverywhere: 'Search the whole catalogue',
    similarTitle: 'Materials close to your search',
    zipInside: "What's inside?",
    zipSummary: (n, size) => `${n} ${n === 1 ? 'file' : 'files'} · ${size} uncompressed`,
    zipTruncated: 'showing the first ones',
    zipRoot: 'Main folder',
    zipEmpty: 'The ZIP is empty.',
    zipUnreadable: 'The contents of this ZIP could not be read. You can still download it.',
    skipToMaterials: 'Skip to materials',
    newBadge: 'New',
    quickLook: 'Quick look',
    quickLookAria: (title) => `Quick look: ${title}`,
    favorite: 'Favourite',
    download: 'Download',
    downloadAria: (title) => `Download ${title}`,
    endOfList: "You've reached the end — no more materials match these filters.",
    loadingMore: 'Loading more materials…',
    prevMaterial: 'Previous material',
    nextMaterial: 'Next material',
    prevTitle: 'Previous (←)',
    nextTitle: 'Next (→)',
    closeTitle: 'Close (Esc)',
    closeQuickLook: 'Close quick look',
    position: (i, n) => `${i} of ${n}`,
    noPreview: (kind, ext) => `${kind} (${ext}) · no preview, download it to open it`,
    pdfPreview: 'PDF preview',
    copyLink: 'Copy link',
    open: 'Open',
    metaLine: 'Product line',
    metaCategory: 'Category',
    metaFormat: 'Format',
    metaLanguage: 'Language',
    metaPublished: 'Published',
    metaFile: 'File',
    seeAllOf: (n) => `See everything in ${n}`,
    seeCategory: 'See the whole category',
    related: 'Related materials',
    quickSearch: 'Quick search',
    palettePlaceholder: 'Search materials, lines, categories or formats…',
    paletteNav: 'navigate',
    paletteOpen: 'open',
    paletteClose: 'close',
    paletteQuick: 'Quick access',
    paletteNews: (n) => `New in the last ${n} days`,
    nMaterials: (n) => `${n} ${plural(n, 'material', 'materials')}`,
    nSaved: (n) => `${n} saved`,
    nDownloaded: (n) => `${n} downloaded`,
    recentUploads: 'Recently uploaded',
    paletteGroup_brand: 'Product lines',
    paletteGroup_mt: 'Categories',
    paletteGroup_ft: 'File types',
    paletteGroup_lang: 'Languages',
    materials: 'Materials',
    apply: 'Apply',
    nothingMatches: (q) => `Nothing matches “${q}”.`,
    tryHint: 'Try a product line, a category or a format (e.g. “pdf”).',
    recentSearches: 'Recent searches',
    exploreCategory: 'Browse by category',
    suggestions: 'Suggestions',
    filterBy: 'Filter by',
    seeResults: (n, q) => (n === 1 ? `See the result for “${q}”` : `See all ${n} results for “${q}”`),
    noResultsShort: (q) => `No results for “${q}”`,
    removeRecent: 'Remove from recent',
    suggestAria: 'Search suggestions',
    kindLabel_brand: 'Line',
    kindLabel_mt: 'Category',
    kindLabel_ft: 'Type',
    kindLabel_lang: 'Language',
    removedFav: 'Removed from favourites',
    savedFav: 'Saved to favourites',
    viewLinkCopied: 'Link copied: anyone who opens it will see this same filtered view.',
    copyFailedAddress: "Couldn't copy. Copy the address from the browser bar.",
    assetLinkCopied: 'Link to the material copied',
    assetLinkFailed: "Couldn't copy the link",
    backToTop: 'Back to top',
    summaryAria: 'Summary',
    privateBadge: 'Private',
    viewAsBanner: (name, by) => `You are viewing the catalogue as <strong>${name}</strong> (read-only). Opened by ${by}.`,
    viewAsExit: 'Leave this view',
    readOnlyViewAs: 'Read-only while viewing as another user',
    sinceLastVisit: (n) => `New since your last visit · ${n}`,
    kitsRail: 'Marketing kits',
    kitCount: (n) => `${n} ${plural(n, 'material', 'materials')}`,
    kitLabel: 'Kit',
    kitDownload: (size) => `Download kit (ZIP${size ? ` · ${size}` : ''})`,
    kitCopyLink: 'Copy link',
    kitLinkCopied: 'Kit link copied',
    kitExit: 'Leave kit',
    kitNotFound: "This kit doesn't exist or has no materials for your product lines.",
    onlyKit: (name) => `Kit: ${name}`,
    select: 'Select',
    selectTitle: 'Select several materials to download them together as a ZIP',
    selectAria: (title) => `Select ${title}`,
    selectedN: (n, size) => (n ? `${n} selected${size ? ` · ${size}` : ''}` : 'Tap the materials you want to download together'),
    selectAllVisible: (n) => `Select all ${n}`,
    clearSelection: 'Clear selection',
    exitSelect: 'Leave selection',
    selectionBar: 'Selected materials',
    downloadZip: 'Download ZIP',
    zipPreparing: (i, n) => `Preparing ZIP… ${i} of ${n}`,
    zipCompressing: 'Creating the ZIP file…',
    zipReady: 'ZIP downloaded',
    zipTooBig: (max) => `The selection is over ${max}. Select fewer materials or download the largest ones separately.`,
    zipFailed: (n) => `ZIP downloaded. ${n} ${plural(n, "file couldn't be added", "files couldn't be added")}.`,
    zipError: "Couldn't create the ZIP. Please try again.",
    saveAsKit: 'Save as kit',
    kitNamePrompt: 'Kit name (distributors will see it):',
    kitSaved: 'Kit saved. Link copied to the clipboard.',
    kitSaveFailed: "Couldn't save the kit",
    digestOn: 'New-materials email digest: on',
    digestOff: 'New-materials email digest: off',
    digestSaved: (on) => (on ? "You'll get the new-materials email digest" : "You won't get the new-materials digest any more"),
    favSyncFailed: "Couldn't save the favourite to your account",
  },
}

function initialLanguage() {
  const saved = storageGet('v2_lang')
  if (saved === 'es' || saved === 'en') return saved
  const user = readJson('catalog_user', {})
  if (String(user.language || '').toUpperCase().startsWith('EN')) return 'en'
  return 'es'
}

function t(key, ...args) {
  const value = I18N[state.lang][key] ?? I18N.es[key]
  return typeof value === 'function' ? value(...args) : value ?? key
}

// Content languages stored on assets.language (ESP / ENG / POR today).
const LANGUAGE_NAMES = {
  ESP: { es: 'Español', en: 'Spanish', short: 'ES' },
  ENG: { es: 'Inglés', en: 'English', short: 'EN' },
  POR: { es: 'Portugués', en: 'Portuguese', short: 'PT' },
  FRA: { es: 'Francés', en: 'French', short: 'FR' },
  ITA: { es: 'Italiano', en: 'Italian', short: 'IT' },
  DEU: { es: 'Alemán', en: 'German', short: 'DE' },
  ARA: { es: 'Árabe', en: 'Arabic', short: 'AR' },
  RUS: { es: 'Ruso', en: 'Russian', short: 'RU' },
  POL: { es: 'Polaco', en: 'Polish', short: 'PL' },
  UKR: { es: 'Ucraniano', en: 'Ukrainian', short: 'UK' },
  TUR: { es: 'Turco', en: 'Turkish', short: 'TR' },
  ZHO: { es: 'Chino', en: 'Chinese', short: 'ZH' },
  // Logos, images, packshots…: valid in any language.
  MUL: { es: 'Sin idioma (todos)', en: 'Any language', short: '' },
}
const LANGUAGE_ALIASES = { ES: 'ESP', SPA: 'ESP', EN: 'ENG', PT: 'POR', FR: 'FRA', FRE: 'FRA', IT: 'ITA', DE: 'DEU', GER: 'DEU', AR: 'ARA', RU: 'RUS', PL: 'POL', UK: 'UKR', TR: 'TUR', ZH: 'ZHO', CHI: 'ZHO' }

function assetLanguage(asset) {
  const raw = String(asset.language || '').trim().toUpperCase()
  if (!raw) return ''
  return LANGUAGE_ALIASES[raw] || raw
}
function languageName(code, lang = state.lang) {
  return LANGUAGE_NAMES[code] ? LANGUAGE_NAMES[code][lang] : code
}
function languageShort(code) {
  return LANGUAGE_NAMES[code] ? LANGUAGE_NAMES[code].short : code.slice(0, 2)
}

// ---- Auth (identical mechanism to catalog.js) ----
const checkAuth = async () => {
  const token = storageGet('catalog_token')
  const redirectTarget = encodeURIComponent(window.location.pathname + window.location.search)
  const loginUrl = `/login?redirect=${redirectTarget}`

  // No saved token is fine if the browser holds a session cookie (e.g.
  // signed in through /admin): the server checks either.
  try {
    const response = await axios.post('/api/public/verify-token', token ? { token } : {})
    if (!response.data.valid) {
      storageRemove('catalog_token')
      storageRemove('catalog_user')
      window.location.href = loginUrl
      return false
    }
    state.materialLanguages = response.data.material_languages || []
    if (response.data.impersonated_by) {
      // "Ver como usuario": keep the viewed user in memory only, so the
      // admin's own saved session is untouched.
      state.viewAs = { by: response.data.impersonated_by, user: response.data.user }
    } else if (response.data.user) {
      // Keep fields only the login response carries (country, language…).
      const merged = { ...readJson('catalog_user', {}), ...response.data.user }
      storageSet('catalog_user', JSON.stringify(merged), { alsoSession: true })
    }
    return true
  } catch (error) {
    window.location.href = loginUrl
    return false
  }
}

async function logout() {
  // Clears the HttpOnly session cookie on the server, then local state.
  try { await axios.post('/api/auth/logout') } catch (e) { /* expires anyway */ }
  storageRemove('catalog_token')
  storageRemove('catalog_user')
  window.location.href = '/login'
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
  async getMyActivity() {
    const response = await axios.get(`/api/public/my-activity?_t=${Date.now()}`, { headers: this.getHeaders() })
    return response.data
  },
  async getPopularDownloads() {
    const response = await axios.get(`/api/public/popular-downloads?_t=${Date.now()}`, { headers: this.getHeaders() })
    return response.data
  },
  async getMyState() {
    const response = await axios.get(`/api/public/me/state?_t=${Date.now()}`, { headers: this.getHeaders() })
    return response.data
  },
  async markSeen() {
    await axios.post('/api/public/me/seen', {}, { headers: this.getHeaders() })
  },
  async setFavorite(assetId, on) {
    const url = `/api/public/favorites/${assetId}`
    if (on) await axios.put(url, {}, { headers: this.getHeaders() })
    else await axios.delete(url, { headers: this.getHeaders() })
  },
  async importFavorites(ids) {
    await axios.post('/api/public/favorites/import', { ids }, { headers: this.getHeaders() })
  },
  async setDigest(optIn) {
    await axios.put('/api/public/me/digest', { optIn }, { headers: this.getHeaders() })
  },
  async getKits() {
    const response = await axios.get(`/api/public/kits?_t=${Date.now()}`, { headers: this.getHeaders() })
    return response.data.kits || []
  },
  async createKit(body) {
    const response = await axios.post('/api/kits', body, { headers: this.getHeaders() })
    return response.data
  },
}

const trackDownload = async (assetId) => {
  const id = parseInt(assetId, 10)
  // Show it in "Tus descargas" straight away, without waiting for a refetch.
  const previous = state.myDownloads.find((d) => Number(d.asset_id) === id)
  state.myDownloads = [
    { asset_id: id, last_at: new Date().toISOString(), times: (previous ? Number(previous.times) || 0 : 0) + 1 },
    ...state.myDownloads.filter((d) => Number(d.asset_id) !== id),
  ]
  updateHeaderBadges()
  renderRails()
  try {
    const catalogUser = readJson('catalog_user', {})
    if (!catalogUser.id) return
    await axios.post('/api/analytics/track/download', { assetId: id }, { headers: api.getHeaders() })
  } catch (error) {
    console.error('❌ Failed to track download:', error)
  }
}

// Opening a material in quick look counts as a view (same endpoint the
// shareable /asset/:id page uses), once per material per page load, and
// adds it to this browser's "Vistos recientemente" immediately.
const viewedThisSession = new Set()
function recordView(assetId) {
  const id = Number(assetId)
  const list = readJson('v2_recent_views', []).filter((v) => Number(v.asset_id) !== id)
  list.unshift({ asset_id: id, last_at: new Date().toISOString() })
  storageSet('v2_recent_views', JSON.stringify(list.slice(0, 30)))
  if (!viewedThisSession.has(id)) {
    viewedThisSession.add(id)
    const catalogUser = readJson('catalog_user', {})
    if (catalogUser.id) {
      axios.post('/api/analytics/track/view', { assetId: id }, { headers: api.getHeaders() }).catch(() => {})
    }
  }
  renderRails()
}

// ---- Small helpers ----
function normalizeFileType(fileType) {
  return (fileType || '').toLowerCase()
}

// ---- File kinds: what a file IS for the person downloading it, not its
// MIME type. Stored types are raw MIME strings ("application/vnd.
// openxmlformats-officedocument.presentationml.presentation"), sometimes
// empty (.psb), and the same format can arrive under two MIME types (zip),
// so the kind comes from the file's extension first, MIME second. ----
const FILE_KINDS = [
  { id: 'video', label: { es: 'Vídeo', en: 'Video' }, short: { es: 'VÍDEO', en: 'VIDEO' }, icon: 'icon-k-video', color: '#2563eb', exts: ['mp4', 'mov', 'm4v', 'webm', 'avi', 'mkv', 'wmv'] },
  { id: 'imagen', label: { es: 'Imagen', en: 'Image' }, short: { es: 'IMAGEN', en: 'IMAGE' }, icon: 'icon-k-image', color: '#7c3aed', exts: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'tif', 'tiff', 'bmp'] },
  { id: 'pdf', label: { es: 'PDF', en: 'PDF' }, short: { es: 'PDF', en: 'PDF' }, icon: 'icon-k-pdf', color: '#dc2626', exts: ['pdf'] },
  { id: 'presentacion', label: { es: 'Presentación', en: 'Presentation' }, short: { es: 'PRESENT.', en: 'SLIDES' }, icon: 'icon-k-slides', color: '#ea580c', exts: ['ppt', 'pptx', 'pps', 'ppsx', 'key', 'odp'] },
  { id: 'documento', label: { es: 'Documento de texto', en: 'Text document' }, short: { es: 'DOC', en: 'DOC' }, icon: 'icon-k-doc', color: '#0369a1', exts: ['doc', 'docx', 'odt', 'rtf', 'txt', 'pages'] },
  { id: 'hoja', label: { es: 'Hoja de cálculo', en: 'Spreadsheet' }, short: { es: 'HOJA', en: 'SHEET' }, icon: 'icon-k-sheet', color: '#15803d', exts: ['xls', 'xlsx', 'csv', 'ods', 'numbers'] },
  { id: 'diseno', label: { es: 'Archivo de diseño', en: 'Design file' }, short: { es: 'DISEÑO', en: 'DESIGN' }, icon: 'icon-k-design', color: '#db2777', exts: ['ai', 'eps', 'psd', 'psb', 'indd', 'idml', 'svg', 'cdr', 'sketch', 'fig'] },
  { id: 'comprimido', label: { es: 'Comprimido (ZIP)', en: 'Compressed (ZIP)' }, short: { es: 'ZIP', en: 'ZIP' }, icon: 'icon-archive', color: '#b45309', exts: ['zip', 'rar', '7z', 'tar', 'gz'] },
  { id: 'audio', label: { es: 'Audio', en: 'Audio' }, short: { es: 'AUDIO', en: 'AUDIO' }, icon: 'icon-k-audio', color: '#0f766e', exts: ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac'] },
  { id: 'otro', label: { es: 'Otros formatos', en: 'Other formats' }, short: { es: 'ARCHIVO', en: 'FILE' }, icon: 'icon-file', color: '#64748b', exts: [] },
]
const FILE_KIND_BY_ID = new Map(FILE_KINDS.map((k) => [k.id, k]))
const EXT_TO_KIND = new Map()
FILE_KINDS.forEach((k) => k.exts.forEach((ext) => EXT_TO_KIND.set(ext, k.id)))
const MIME_TO_EXT = {
  'application/pdf': 'pdf',
  'application/postscript': 'ai',
  'application/illustrator': 'ai',
  'application/zip': 'zip',
  'application/x-zip-compressed': 'zip',
  'application/x-rar-compressed': 'rar',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-excel': 'xls',
  'image/jpeg': 'jpg',
  'image/svg+xml': 'svg',
  'image/vnd.adobe.photoshop': 'psd',
  'video/quicktime': 'mov',
  'audio/mpeg': 'mp3',
  'text/csv': 'csv',
}

const fileInfoCache = new Map()
function fileInfo(asset) {
  const cacheKey = `${asset.file_type}|${asset.original_filename}`
  if (fileInfoCache.has(cacheKey)) return fileInfoCache.get(cacheKey)
  const mime = normalizeFileType(asset.file_type)
  const nameExt = (String(asset.original_filename || asset.filename || '').match(/\.([a-z0-9]{1,5})$/i) || [])[1]
  let ext = nameExt ? nameExt.toLowerCase() : MIME_TO_EXT[mime] || (mime.includes('/') ? mime.split('/')[1] : mime)
  if (!ext || ext.length > 5) ext = ''
  let kind = EXT_TO_KIND.get(ext)
  if (!kind) {
    kind = mime.startsWith('video/') ? 'video'
      : mime.startsWith('image/') ? 'imagen'
        : mime.startsWith('audio/') ? 'audio'
          : mime.includes('pdf') ? 'pdf'
            : /presentation|powerpoint/.test(mime) ? 'presentacion'
              : /spreadsheet|excel|csv/.test(mime) ? 'hoja'
                : /word|^text\//.test(mime) ? 'documento'
                  : /zip|compressed|rar|7z/.test(mime) ? 'comprimido'
                    : /postscript|illustrator|photoshop/.test(mime) ? 'diseno'
                      : 'otro'
  }
  const def = FILE_KIND_BY_ID.get(kind)
  const info = { ext, kind, icon: def.icon, color: def.color }
  fileInfoCache.set(cacheKey, info)
  return info
}
function kindName(kindId, lang = state.lang) {
  const def = FILE_KIND_BY_ID.get(kindId)
  return def ? def.label[lang] : kindId
}
// Badge text: the real extension ("PPTX", "PSB"); the kind if there's none.
function extLabel(asset) {
  const info = fileInfo(asset)
  return info.ext ? info.ext.toUpperCase() : FILE_KIND_BY_ID.get(info.kind).short[state.lang]
}

// Placeholder for materials with no preview: the kind's icon in its colour.
function kindPlaceholder(asset, size = '2.5rem') {
  const info = fileInfo(asset)
  return `<svg class="vc-icon" style="width:${size};height:${size};color:${info.color};" aria-hidden="true"><use href="#${info.icon}"></use></svg>`
}

function kindTint(asset) {
  return `background: color-mix(in srgb, ${fileInfo(asset).color} 9%, var(--gray-0));`
}

function isImageType(fileType) {
  const ft = normalizeFileType(fileType)
  return ft.includes('image') || /jpg|jpeg|png|webp|gif|svg/.test(ft)
}
function isVideoType(fileType) {
  const ft = normalizeFileType(fileType)
  return ft.includes('video') || /mp4|mov|avi|webm/.test(ft)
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
  return new Date(time).toLocaleDateString(t('dateLocale'), { day: 'numeric', month: 'short', year: 'numeric' })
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
// Accent-insensitive highlight of every query token. Precomposed Spanish
// characters normalise 1:1, so indexes in the normalised string line up
// with the original; if they ever don't, fall back to plain text.
function highlightTokens(text, tokens) {
  const source = String(text || '')
  const norm = normalizeText(source)
  if (!tokens || !tokens.length || norm.length !== source.length) return escapeHtml(source)
  const marked = new Array(source.length).fill(false)
  tokens.forEach((token) => {
    if (token.length < 2) return
    for (let i = norm.indexOf(token); i !== -1; i = norm.indexOf(token, i + token.length)) {
      for (let k = i; k < i + token.length; k++) marked[k] = true
    }
  })
  let out = ''
  let open = false
  for (let i = 0; i < source.length; i++) {
    if (marked[i] && !open) { out += '<mark>'; open = true }
    if (!marked[i] && open) { out += '</mark>'; open = false }
    out += escapeHtml(source[i])
  }
  return open ? `${out}</mark>` : out
}
function assetTitle(asset) {
  return asset.title || asset.original_filename || `Material ${asset.id}`
}
// Category icon + colour, keyed by material_types.name (the stable internal
// id, e.g. "sales_materials") so renaming a category or switching language
// keeps its icon. Unknown categories get a neutral one.
const CATEGORY_STYLES = {
  brand_books: { icon: 'icon-c-book', color: '#002245' },
  logo: { icon: 'icon-c-logo', color: '#db2777' },
  typography: { icon: 'icon-c-type', color: '#475569' },
  packshots: { icon: 'icon-c-bottle', color: '#0891b2' },
  images: { icon: 'icon-k-image', color: '#7c3aed' },
  video: { icon: 'icon-k-video', color: '#2563eb' },
  slide_kits: { icon: 'icon-k-slides', color: '#ea580c' },
  sales_materials: { icon: 'icon-c-briefcase', color: '#0071f2' },
  marketing: { icon: 'icon-c-megaphone', color: '#d97706' },
  training: { icon: 'icon-c-cap', color: '#15803d' },
  medical: { icon: 'icon-c-flask', color: '#0f766e' },
  events: { icon: 'icon-c-calendar', color: '#9333ea' },
  social: { icon: 'icon-c-share', color: '#e11d48' },
  press: { icon: 'icon-c-news', color: '#64748b' },
  graphics: { icon: 'icon-c-shapes', color: '#c026d3' },
}
function categoryStyle(mt) {
  return (mt && CATEGORY_STYLES[String(mt.name || '').toLowerCase()]) || { icon: 'icon-layers', color: '#3a5c7d' }
}

// Category name in the interface language (display_name is the English one).
function mtName(mt, lang = state.lang) {
  if (!mt) return ''
  return lang === 'es' ? (mt.display_name_es || mt.display_name) : (mt.display_name || mt.display_name_es)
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
  'icon-help': '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  'icon-play': '<polygon points="6 4 20 12 6 20 6 4"/>',
  'icon-check': '<polyline points="20 6 9 17 4 12"/>',
  'icon-grid': '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  'icon-list': '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
  'icon-link': '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  'icon-arrow-up': '<line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/>',
  'icon-chevron-right': '<polyline points="9 18 15 12 9 6"/>',
  'icon-external': '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
  'icon-sparkles': '<path d="M12 3l1.9 4.6 4.6 1.9-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z"/>',
  'icon-eye': '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  'icon-clock': '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  'icon-return': '<polyline points="9 10 4 15 9 20"/><path d="M20 4v7a4 4 0 0 1-4 4H4"/>',
  'icon-globe': '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
  'icon-bolt': '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
  'icon-key': '<circle cx="7.5" cy="15.5" r="5.5"/><path d="M21 2l-9.6 9.6"/><path d="M15.5 7.5l3 3L22 7l-3-3"/>',
  'icon-logout': '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  'icon-dashboard': '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
  // Categories
  'icon-c-book': '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  'icon-c-logo': '<path d="M12 2l8.66 5v10L12 22l-8.66-5V7z"/><circle cx="12" cy="12" r="3"/>',
  'icon-c-type': '<polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/>',
  'icon-c-bottle': '<rect x="10" y="2" width="4" height="3" rx="1"/><path d="M9 5h6l1 3v12a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V8z"/><line x1="8" y1="12" x2="16" y2="12"/>',
  'icon-c-briefcase': '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
  'icon-c-megaphone': '<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>',
  'icon-c-cap': '<path d="M22 10L12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/>',
  'icon-c-flask': '<path d="M9 2h6"/><path d="M10 2v7L4.5 18.5A2 2 0 0 0 6.2 21h11.6a2 2 0 0 0 1.7-2.5L14 9V2"/><line x1="7" y1="15" x2="17" y2="15"/>',
  'icon-c-calendar': '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  'icon-c-share': '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>',
  'icon-c-news': '<path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><line x1="10" y1="7" x2="18" y2="7"/><line x1="10" y1="11" x2="18" y2="11"/><line x1="10" y1="15" x2="15" y2="15"/>',
  'icon-c-shapes': '<circle cx="7" cy="7" r="4"/><rect x="13" y="13" width="8" height="8" rx="1"/><path d="M17 3l4 7h-8z"/>',
  // File kinds
  'icon-k-video': '<rect x="2" y="5" width="20" height="14" rx="2"/><polygon points="10 9 15 12 10 15 10 9"/>',
  'icon-k-image': '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>',
  'icon-k-pdf': '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M8 17v-4h1.5a1.5 1.5 0 0 1 0 3H8"/><path d="M13 13v4h1a2 2 0 0 0 0-4h-1z"/>',
  'icon-k-slides': '<rect x="2" y="3" width="20" height="13" rx="2"/><line x1="12" y1="16" x2="12" y2="21"/><line x1="8" y1="21" x2="16" y2="21"/><polyline points="7 12 10 9 13 11 17 7"/>',
  'icon-k-doc': '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="16" y2="17"/><line x1="8" y1="9" x2="10" y2="9"/>',
  'icon-k-sheet': '<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/>',
  'icon-k-design': '<path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="M2 2l7.59 7.59"/><circle cx="11" cy="11" r="2"/>',
  'icon-k-audio': '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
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

// ============================================
// Search engine — shared by the main search box, its autocomplete and
// the command palette. Every word typed must match (AND), in any order,
// accent-insensitive, against the title, the product lines, category
// (ES and EN), file kind and extension, content language, labels, the
// file name and the description, with:
//   - prefix matching while typing ("velu" → VELURIA),
//   - typo tolerance (1 typo from 4 letters, 2 from 8: "reveql" → REVEAL),
//   - ES/EN synonyms ("logo" ↔ "logotipo", "imagen" → jpg/png, "rrss" → redes),
// and results ranked by where and how well each word matched.
// ============================================
const SYNONYM_GROUPS = [
  ['video', 'videos', 'mp4', 'mov', 'clip'],
  ['imagen', 'imagenes', 'image', 'images', 'foto', 'fotos', 'jpg', 'jpeg', 'png', 'webp'],
  ['logo', 'logos', 'logotipo', 'logotipos'],
  ['diseno', 'design', 'editable', 'editables', 'photoshop', 'psd', 'psb', 'illustrator', 'ai', 'eps', 'indesign', 'indd', 'vector', 'vectorial', 'svg'],
  ['redes', 'rrss', 'social', 'sociales', 'instagram', 'post', 'posts', 'stories', 'carrusel'],
  ['catalogo', 'catalogos', 'catalog', 'catalogue'],
  ['diptico', 'dipticos', 'triptico', 'tripticos', 'folleto', 'folletos', 'brochure', 'leaflet', 'flyer'],
  ['ficha', 'fichas', 'datasheet'],
  ['presentacion', 'presentaciones', 'presentation', 'pptx', 'ppt', 'deck', 'slides'],
  ['formacion', 'training', 'guia', 'guide', 'manual'],
  ['packshot', 'packshots', 'bodegon'],
  ['comprimido', 'zip', 'rar', 'pack'],
  ['es', 'esp', 'espanol', 'spanish', 'castellano'],
  ['en', 'eng', 'ingles', 'english'],
  ['pt', 'por', 'portugues', 'portuguese'],
]
const SYNONYMS = new Map()
SYNONYM_GROUPS.forEach((group) => group.forEach((word) => SYNONYMS.set(word, group)))

const FIELD_WEIGHTS = { title: 3, meta: 2, extra: 1 }

function tokenize(text) {
  return normalizeText(text).split(/[^a-z0-9]+/).filter(Boolean)
}

function parseQuery(raw) {
  return tokenize(raw).slice(0, 8)
}

// Damerau-Levenshtein with an early exit once every cell exceeds `max`.
function editDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let prevPrev = null
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    let rowMin = i
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let value = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost)
      if (prevPrev && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) value = Math.min(value, prevPrev[j - 2] + 1)
      cur[j] = value
      if (value < rowMin) rowMin = value
    }
    if (rowMin > max) return max + 1
    prevPrev = prev
    prev = cur
  }
  return prev[b.length]
}

function allowedTypos(token) {
  return token.length >= 8 ? 2 : token.length >= 4 ? 1 : 0
}

function matchWord(token, word, fuzzy) {
  if (word === token) return 1
  if (token.length >= 2 && word.startsWith(token)) return 0.85
  // Mid-word matches only for longer words: "logo" must not hit "catálogo".
  if (token.length >= 5 && word.includes(token)) return 0.55
  if (!fuzzy) return 0
  const typos = allowedTypos(token)
  if (!typos) return 0
  if (Math.abs(word.length - token.length) <= typos && editDistance(token, word, typos) <= typos) return 0.45
  // A typo in a word that's still being typed: "velr" → "veluria".
  if (word.length > token.length && editDistance(token, word.slice(0, token.length), 1) <= 1) return 0.35
  return 0
}

function matchField(token, words, fuzzy = true) {
  let best = 0
  for (const word of words) {
    const score = matchWord(token, word, fuzzy)
    if (score > best) {
      best = score
      if (best === 1) break
    }
  }
  return best
}

// Indexed in BOTH interface languages, so a search works whichever one
// the viewer is using ("presentation" and "presentación" both match).
function buildSearchIndex() {
  state.searchIndex = new Map()
  state.allAssets.forEach((asset) => {
    const lines = Array.from(assetBrandIds(asset)).map((id) => state.brandsById.get(id)?.display_name).filter(Boolean)
    const categories = assetCategoryIds(asset).map((id) => state.materialTypesById.get(id)).filter(Boolean)
    const info = fileInfo(asset)
    const langCode = assetLanguage(asset)
    const labels = (asset.labels || []).map((l) => l.name)
    state.searchIndex.set(asset.id, {
      title: tokenize(assetTitle(asset)),
      meta: tokenize([
        ...lines,
        ...categories.flatMap((mt) => [mtName(mt, 'es'), mtName(mt, 'en')]),
        kindName(info.kind, 'es'), kindName(info.kind, 'en'), info.ext,
        langCode, langCode && languageName(langCode, 'es'), langCode && languageName(langCode, 'en'),
        ...labels,
      ].filter(Boolean).join(' ')),
      extra: tokenize(`${asset.original_filename || ''} ${asset.description || ''} ${assetTags(asset)}`),
      titleNorm: normalizeText(assetTitle(asset)),
    })
  })
}

// Words people can search for, most frequent first, keeping the
// best-looking spelling (accents, brand capitals) for suggestions.
function buildVocabulary() {
  const freq = new Map()
  const surface = new Map()
  const add = (text, weight) => {
    String(text || '').split(/[^\p{L}\p{N}]+/u).forEach((original) => {
      const word = normalizeText(original)
      if (word.length < 3 || /^\d+$/.test(word)) return
      freq.set(word, (freq.get(word) || 0) + weight)
      if (!surface.has(word) || /[^\x00-\x7f]/.test(original)) surface.set(word, original)
    })
  }
  state.allAssets.forEach((a) => add(assetTitle(a), 1))
  state.brands.forEach((b) => add(b.display_name, 6))
  state.materialTypes.forEach((mt) => {
    add(mtName(mt, 'es'), 6)
    add(mtName(mt, 'en'), 6)
  })
  state.vocabulary = Array.from(freq.entries()).sort((a, b) => b[1] - a[1]).map(([word]) => word)
  state.vocabularySet = new Set(state.vocabulary)
  state.vocabSurface = surface
}

function assetTags(asset) {
  const raw = asset.tags
  if (!raw) return ''
  try {
    const list = Array.isArray(raw) ? raw : JSON.parse(raw)
    return Array.isArray(list) ? list.join(' ') : String(raw)
  } catch {
    return String(raw)
  }
}

// Fallback for an empty result: materials that match SOME of the words
// (at least half), ranked by how many and how well. Respects every filter
// except the search itself, so it never shows what the user can't open.
function similarAssets(tokens, limit = 8) {
  if (!tokens.length) return []
  const need = Math.max(1, Math.ceil(tokens.length / 2))
  const out = []
  const kit = currentKit()
  const kitOrder = kit ? new Map(kit.asset_ids.map((id, i) => [id, i])) : null
  const mine = state.downloadsOnly ? downloadedIds() : null
  for (const asset of state.allAssets) {
    if (!passesFilters(asset, mine, kitOrder)) continue
    let hits = 0
    let total = 0
    for (const token of tokens) {
      const score = scoreAsset(asset, [token], '')
      if (score > 0) {
        hits++
        total += score
      }
    }
    if (hits >= need) out.push({ asset, rank: hits * 10 + total })
  }
  return out.sort((a, b) => b.rank - a.rank).slice(0, limit).map((x) => x.asset)
}

// 0 = no match. Synonyms only match exactly/by prefix (no typos on top of
// a synonym, which would get too loose).
function scoreAsset(asset, tokens, rawNorm) {
  const index = state.searchIndex.get(asset.id)
  if (!index) return 0
  let total = 0
  for (const token of tokens) {
    let best = 0
    for (const field of ['title', 'meta', 'extra']) {
      const score = matchField(token, index[field], true) * FIELD_WEIGHTS[field]
      if (score > best) best = score
    }
    const group = SYNONYMS.get(token)
    if (group) {
      for (const synonym of group) {
        if (synonym === token) continue
        for (const field of ['title', 'meta', 'extra']) {
          const score = matchField(synonym, index[field], false) * FIELD_WEIGHTS[field] * 0.85
          if (score > best) best = score
        }
      }
    }
    if (best === 0) return 0
    total += best
  }
  if (rawNorm && index.titleNorm.startsWith(rawNorm)) total += 3
  else if (rawNorm.length > 2 && index.titleNorm.includes(rawNorm)) total += 1.5
  return total
}

function filterSuggestions(tokens) {
  if (!tokens.length) return []
  const out = []
  const consider = (kind, id, label, count, iconId, extraWords = '', color = '') => {
    if (!count) return
    const words = tokenize(`${label} ${extraWords}`)
    let score = 0
    for (const token of tokens) score += matchField(token, words, true)
    if (score > 0) out.push({ kind, id, label, count, icon: iconId, color, score })
  }
  state.brands.forEach((b) => consider('brand', b.id, b.display_name, countAssets((a) => assetBrandIds(a).has(b.id)), 'icon-tag'))
  state.materialTypes.forEach((mt) => consider('mt', mt.id, mtName(mt), countAssets((a) => assetCategoryIds(a).includes(mt.id)), categoryStyle(mt).icon, `${mtName(mt, 'es')} ${mtName(mt, 'en')}`, categoryStyle(mt).color))
  state.fileTypeFacets.forEach((f) => consider('ft', f.id, kindName(f.id), f.count, f.icon, `${kindName(f.id, 'es')} ${kindName(f.id, 'en')} ${f.hint}`, f.color))
  state.languageFacets.forEach((f) => consider('lang', f.id, languageName(f.id), f.count, 'icon-globe', `${languageName(f.id, 'es')} ${languageName(f.id, 'en')}`))
  return out.sort((a, b) => b.score - a.score || b.count - a.count)
}

// "¿Quizás querías decir…?" — replaces unknown words with the closest
// known one, and only offers it if the corrected search finds something.
function correctedQuery(tokens) {
  if (!tokens.length || !state.vocabulary) return null
  let changed = false
  const corrected = tokens.map((token) => {
    if (state.vocabularySet.has(token) || SYNONYMS.has(token) || token.length < 3) return state.vocabSurface.get(token) || token
    let best = null
    let bestDistance = token.length >= 5 ? 3 : 2
    for (const word of state.vocabulary) {
      if (Math.abs(word.length - token.length) > 2) continue
      const distance = editDistance(token, word, 2)
      if (distance < bestDistance) {
        best = word
        bestDistance = distance
        if (distance === 1) break
      }
    }
    if (!best) return token
    changed = true
    return state.vocabSurface.get(best) || best
  })
  if (!changed) return null
  const suggestion = corrected.join(' ')
  const suggestionTokens = parseQuery(suggestion)
  const rawNorm = normalizeText(suggestion)
  return state.allAssets.some((a) => scoreAsset(a, suggestionTokens, rawNorm) > 0) ? suggestion : null
}

function completionsFor(raw) {
  if (!state.vocabulary || /\s$/.test(raw)) return []
  const match = raw.match(/^(.*?)(\S+)$/)
  if (!match) return []
  const [, before, last] = match
  const partial = normalizeText(last)
  if (partial.length < 2) return []
  const words = []
  for (const word of state.vocabulary) {
    if (word.length > partial.length && word.startsWith(partial)) words.push(word)
    if (words.length >= 3) break
  }
  if (!words.length && partial.length >= 4) {
    for (const word of state.vocabulary) {
      if (word.length > partial.length && editDistance(partial, word.slice(0, partial.length), 1) <= 1) words.push(word)
      if (words.length >= 2) break
    }
  }
  return words.map((word) => `${before}${state.vocabSurface.get(word) || word}`)
}

// ---- State ----
const state = {
  lang: 'es',
  loaded: false,
  brands: [],
  brandsById: new Map(),
  materialTypes: [],
  materialTypesById: new Map(),
  fileTypeFacets: [], // [{ id: 'pdf', count, icon, color, hint }]
  languageFacets: [], // [{ id: 'ESP', count }]
  allAssets: [],
  assetsById: new Map(),
  filtered: [],
  visibleCount: 0,
  searchQuery: '',
  searchTokens: [],
  searchIndex: new Map(),
  scores: new Map(),
  vocabulary: null,
  vocabularySet: new Set(),
  vocabSurface: new Map(),
  sort: 'recent',
  // Set once the viewer picks a sort themselves; until then a search
  // switches to "Relevancia" and clearing it switches back.
  sortExplicit: false,
  myDownloads: [], // [{ asset_id, last_at, times }] from /api/public/my-activity
  serverViews: [], // [{ asset_id, last_at }]
  popular: { period: 'month', items: [] }, // [{ asset_id, downloads }]
  view: storageGet('v2_view') === 'list' ? 'list' : 'grid',
  selectedBrandIds: new Set(),
  selectedMaterialTypeIds: new Set(),
  selectedFileTypes: new Set(),
  selectedLanguages: new Set(),
  favoritesOnly: false,
  downloadsOnly: false,
  newOnly: false,
  openAssetId: null,
  // Favorites live in the user's account (/api/public/me/state); this
  // browser copy shows them instantly and is merged into the account once.
  favorites: new Set(readJson('v2_favorites', [])),
  kits: [], // [{ slug, title, title_en, description, description_en, asset_ids }]
  kitSlug: null,
  selectMode: false,
  selected: new Set(),
  zipBusy: false,
  zipStatus: '',
  previousVisit: null, // previous visit (server), for "Nuevo desde tu última visita"
  isStaff: false,
  digestOptIn: true,
  viewAs: null, // { by: { id, name }, user } while an admin views as someone
  materialLanguages: [], // the user's default material languages
}
state.lang = initialLanguage()

// ============================================
// Shell: header actions, hero, toolbar, language filter group and the
// overlays — injected so the server template (src/v2-catalog-template.tsx)
// and the demo page share one implementation.
// ============================================
const FILTER_GROUPS = [
  { id: 'group-linea', options: 'options-linea', badge: 'badge-linea', kind: 'brand', label: 'group_linea' },
  { id: 'group-categoria', options: 'options-categoria', badge: 'badge-categoria', kind: 'mt', label: 'group_categoria' },
  { id: 'group-tipo', options: 'options-tipo', badge: 'badge-tipo', kind: 'ft', label: 'group_tipo' },
  { id: 'group-idioma', options: 'options-idioma', badge: 'badge-idioma', kind: 'lang', label: 'group_idioma' },
]
const GROUP_FOR_KIND = Object.fromEntries(FILTER_GROUPS.map((g) => [g.kind, g.id]))

function enhanceShell() {
  ensureIcons()
  document.documentElement.lang = state.lang
  document.getElementById('result-count')?.remove()

  // Header: logo + a single actions area rebuilt by renderHeaderBar().
  const headerInner = document.querySelector('.vc-header__inner')
  if (headerInner && !document.getElementById('header-actions')) {
    document.getElementById('favorites-toggle')?.remove()
    headerInner.insertAdjacentHTML('beforeend', '<div class="vc-header__actions" id="header-actions"></div>')
  }

  const title = document.querySelector('.vc-section-title')
  if (title) {
    title.outerHTML = `
      <section class="vc-hero" id="hero">
        <div class="vc-hero__intro">
          <div class="vc-skeleton" style="height:30px;width:220px;margin-bottom:12px;"></div>
          <div class="vc-skeleton" style="height:14px;width:min(420px,100%);"></div>
        </div>
        <div class="vc-hero__search" id="hero-search"></div>
      </section>
      <div class="vc-rails" id="rails" hidden></div>
      <section class="vc-kit-banner" id="kit-banner" hidden></section>
      <div class="vc-toolbar" id="toolbar"></div>
    `
  }

  // The search box lives in the hero now, not in the filter panel.
  const searchBlock = document.querySelector('.vc-filters__search')
  if (searchBlock) document.getElementById('hero-search')?.appendChild(searchBlock)

  // "Idioma" filter group, same markup as the template's other groups.
  if (!document.getElementById('group-idioma')) {
    document.getElementById('group-tipo')?.insertAdjacentHTML('afterend', `
      <div class="vc-filter-group is-collapsed" id="group-idioma">
        <div class="vc-filter-group__label" role="button" tabindex="0" aria-expanded="false" onclick="toggleFilterGroup('group-idioma')" onkeydown="if(event.key==='Enter'){toggleFilterGroup('group-idioma')}">
          ${icon('icon-globe')} <span class="vc-filter-group__name"></span>
          <span class="vc-filter-group__label-trailing">
            <span class="vc-filter-group__active-badge" id="badge-idioma"></span>
            ${icon('icon-chevron-down', 'vc-filter-group__toggle-icon')}
          </span>
        </div>
        <div class="vc-filter-group__options" id="options-idioma"></div>
        <div class="vc-filter-group__no-match"></div>
      </div>
    `)
  }

  document.body.insertAdjacentHTML('beforeend', overlaysMarkup())
  document.body.insertAdjacentHTML('beforeend', '<div class="vc-selbar" id="selection-bar" role="region" hidden></div>')

  translateStatic()
  renderHeaderBar()
  applyViewClass()
  renderSkeletonGrid()
  bindSearchBox()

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
  document.addEventListener('click', (event) => {
    if (!event.target.closest('.vc-menu')) closeAccountMenu()
  })
}

function overlaysMarkup() {
  return `
    <div class="vc-drawer" id="quicklook" hidden>
      <div class="vc-drawer__backdrop" onclick="closeQuickLook()"></div>
      <aside class="vc-drawer__panel" role="dialog" aria-modal="true" aria-labelledby="ql-title">
        <header class="vc-drawer__header">
          <div class="vc-drawer__nav" id="ql-nav">
            <button type="button" class="vc-icon-btn" onclick="stepQuickLook(-1)" title="${escapeHtml(t('prevTitle'))}" aria-label="${escapeHtml(t('prevMaterial'))}">${icon('icon-chevron-left')}</button>
            <span id="ql-position"></span>
            <button type="button" class="vc-icon-btn" onclick="stepQuickLook(1)" title="${escapeHtml(t('nextTitle'))}" aria-label="${escapeHtml(t('nextMaterial'))}">${icon('icon-chevron-right')}</button>
          </div>
          <button type="button" class="vc-icon-btn" id="ql-close" onclick="closeQuickLook()" title="${escapeHtml(t('closeTitle'))}" aria-label="${escapeHtml(t('closeQuickLook'))}">${icon('icon-close')}</button>
        </header>
        <div class="vc-drawer__body" id="ql-body"></div>
      </aside>
    </div>

    <div class="vc-drawer vc-help" id="help" hidden>
      <div class="vc-drawer__backdrop" onclick="closeHelp()"></div>
      <aside class="vc-drawer__panel" role="dialog" aria-modal="true" aria-labelledby="help-title">
        <header class="vc-drawer__header">
          <h2 class="vc-help__title" id="help-title"></h2>
          <button type="button" class="vc-icon-btn" onclick="closeHelp()" aria-label="${escapeHtml(t('closeTitle'))}" title="${escapeHtml(t('closeTitle'))}">${icon('icon-close')}</button>
        </header>
        <div class="vc-drawer__body" id="help-body"></div>
      </aside>
    </div>

    <div class="vc-palette" id="palette" hidden>
      <div class="vc-palette__backdrop" onclick="closePalette()"></div>
      <div class="vc-palette__dialog" role="dialog" aria-modal="true" aria-label="${escapeHtml(t('quickSearch'))}">
        <div class="vc-palette__input-wrap">
          ${icon('icon-search')}
          <input type="text" id="palette-input" placeholder="${escapeHtml(t('palettePlaceholder'))}" autocomplete="off"
                 role="combobox" aria-expanded="true" aria-controls="palette-results"
                 oninput="renderPaletteResults()" onkeydown="onPaletteKeydown(event)" />
          <kbd>Esc</kbd>
        </div>
        <div class="vc-palette__results" id="palette-results" role="listbox"></div>
        <footer class="vc-palette__footer">
          <span><kbd>↑</kbd><kbd>↓</kbd> ${escapeHtml(t('paletteNav'))}</span>
          <span><kbd>↵</kbd> ${escapeHtml(t('paletteOpen'))}</span>
          <span><kbd>Esc</kbd> ${escapeHtml(t('paletteClose'))}</span>
        </footer>
      </div>
    </div>

    <div class="vc-toast" id="toast" role="status" aria-live="polite"></div>
    <button type="button" class="vc-back-to-top" id="back-to-top" onclick="window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' })" aria-label="${escapeHtml(t('backToTop'))}">${icon('icon-arrow-up')}</button>
  `
}

// Replaces the first visible text node of an element (keeps its icons).
function setOwnText(el, text) {
  if (!el) return
  const node = Array.from(el.childNodes).find((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim())
  if (node) node.textContent = ` ${text} `
  else el.insertAdjacentText('beforeend', ` ${text}`)
}

// Texts that live in the server template/demo markup.
function translateStatic() {
  const panelTitle = document.querySelector('.vc-filters__title-text')
  if (panelTitle) panelTitle.textContent = t('filters')
  const clear = document.querySelector('.vc-filters__clear')
  if (clear) clear.textContent = t('clearFilters')
  const toggleLabel = document.querySelector('.vc-filters__toggle-label')
  if (toggleLabel && !state.loaded) toggleLabel.textContent = t('showFilters', 0)
  document.querySelector('.vc-filters__toggle')?.setAttribute('title', t('toggleFilters'))
  FILTER_GROUPS.forEach((g) => {
    const group = document.getElementById(g.id)
    if (!group) return
    const label = group.querySelector('.vc-filter-group__label')
    const nameSpan = label.querySelector('.vc-filter-group__name')
    if (nameSpan) nameSpan.textContent = t(g.label)
    else setOwnText(label, t(g.label))
    const noMatch = group.querySelector('.vc-filter-group__no-match')
    if (noMatch) noMatch.textContent = t('noMatchIn', t(g.label))
  })
  const sentinel = document.getElementById('scroll-sentinel')
  if (sentinel && !state.loaded) sentinel.innerHTML = `<div class="vc-spinner"></div> ${escapeHtml(t('loadingMore'))}`
  const input = document.getElementById('search-input')
  if (input) {
    input.setAttribute('placeholder', t('searchPlaceholder'))
    input.setAttribute('aria-label', t('searchPlaceholder'))
  }
  document.getElementById('search-suggest')?.setAttribute('aria-label', t('suggestAria'))
  const skip = document.querySelector('.vc-skip')
  if (skip) skip.textContent = t('skipToMaterials')
  const grid = document.getElementById('asset-grid')
  if (grid && !grid.hasAttribute('tabindex')) grid.setAttribute('tabindex', '-1')
}

function setLanguage(lang) {
  if (lang !== 'es' && lang !== 'en') return
  if (lang === state.lang) return
  state.lang = lang
  storageSet('v2_lang', lang)
  document.documentElement.lang = lang
  closeQuickLook()
  closePalette()
  closeSuggest()
  closeAccountMenu()
  closeHelp()
  // Overlays are static markup: rebuild them in the new language.
  ;['quicklook', 'help', 'palette', 'toast', 'back-to-top'].forEach((id) => document.getElementById(id)?.remove())
  document.body.insertAdjacentHTML('beforeend', overlaysMarkup())
  translateStatic()
  renderHeaderBar()
  if (!state.loaded) return
  renderHero()
  renderToolbar()
  renderFilterPanel()
  filterOptionsBySearch()
  applyFilters()
}

// ============================================
// Header: language, favourites, downloads, quick access / account menu
// ============================================
function downloadedIds() {
  const ids = new Set()
  state.myDownloads.forEach((d) => {
    const id = Number(d.asset_id)
    if (state.assetsById.has(id)) ids.add(id)
  })
  return ids
}

function renderHeaderBar() {
  const actions = document.getElementById('header-actions')
  if (!actions) return
  const user = currentUser()
  const canAdmin = !state.viewAs && (user.role === 'admin' || user.role === 'marketing' || state.isStaff)
  const initials = String(user.name || '?').trim().split(/\s+/).slice(0, 2).map((p) => p.charAt(0).toUpperCase()).join('') || '?'
  const newCount = state.allAssets.filter(isNewAsset).length
  const roleLabel = user.role ? t(`role_${user.role}`) : ''

  actions.innerHTML = `
    <div class="vc-lang" role="group" aria-label="${escapeHtml(t('languageSwitch'))}">
      ${['es', 'en'].map((l) => `<button type="button" data-lang="${l}" aria-pressed="${state.lang === l}" onclick="setLanguage('${l}')">${l.toUpperCase()}</button>`).join('')}
    </div>
    <button type="button" class="vc-header-btn" id="help-toggle" onclick="openHelp()" aria-haspopup="dialog" aria-label="${escapeHtml(t('help'))}" title="${escapeHtml(t('menuHelp'))}">
      ${icon('icon-help')}<span class="vc-header-btn__label">${escapeHtml(t('help'))}</span>
    </button>
    <button type="button" class="vc-header-btn" id="favorites-toggle" onclick="toggleFavoritesOnly()" aria-pressed="${state.favoritesOnly}" aria-label="${escapeHtml(t('favorites'))}">
      ${icon('icon-heart')}<span class="vc-header-btn__label">${escapeHtml(t('favorites'))}</span><span class="vc-header-btn__badge" id="fav-badge"></span>
    </button>
    <button type="button" class="vc-header-btn" id="downloads-toggle" onclick="toggleDownloadsOnly()" aria-pressed="${state.downloadsOnly}" aria-label="${escapeHtml(t('downloads'))}">
      ${icon('icon-download')}<span class="vc-header-btn__label">${escapeHtml(t('downloads'))}</span><span class="vc-header-btn__badge" id="dl-badge"></span>
    </button>
    <div class="vc-menu">
      <button type="button" class="vc-header-btn" id="account-trigger" aria-haspopup="menu" aria-expanded="false" aria-controls="account-menu" onclick="toggleAccountMenu()" aria-label="${escapeHtml(t('quickAccess'))}">
        <span class="vc-header-btn__avatar">${escapeHtml(initials)}</span><span class="vc-header-btn__label">${escapeHtml(t('quickAccess'))}</span>${icon('icon-chevron-down', 'vc-header-btn__chevron')}
      </button>
      <div class="vc-menu__panel" id="account-menu" role="menu" hidden onkeydown="onAccountMenuKeydown(event)">
        <div class="vc-menu__profile">
          <span class="vc-menu__avatar">${escapeHtml(initials)}</span>
          <span class="vc-menu__who">
            <span class="vc-menu__name">${escapeHtml(user.name || '')}</span>
            <span class="vc-menu__email">${escapeHtml(user.email || '')}</span>
            ${roleLabel || user.country ? `<span class="vc-menu__role">${escapeHtml([roleLabel, user.country].filter(Boolean).join(' · '))}</span>` : ''}
          </span>
        </div>
        <button type="button" class="vc-menu__item" role="menuitem" onclick="closeAccountMenu(); toggleNewOnly(true)">${icon('icon-sparkles')} ${escapeHtml(t('menuNews', newCount))}</button>
        <button type="button" class="vc-menu__item" role="menuitemcheckbox" aria-checked="${state.digestOptIn}" onclick="toggleDigest()">${icon('icon-bolt')} ${escapeHtml(t(state.digestOptIn ? 'digestOn' : 'digestOff'))}</button>
        <button type="button" class="vc-menu__item" role="menuitem" onclick="closeAccountMenu(); openPalette()">${icon('icon-search')} ${escapeHtml(t('menuQuickSearch'))} <span class="vc-menu__keys"><kbd>${IS_MAC ? '⌘' : 'Ctrl'}</kbd><kbd>K</kbd></span></button>
        <button type="button" class="vc-menu__item" role="menuitem" onclick="closeAccountMenu(); openHelp()">${icon('icon-help')} ${escapeHtml(t('menuHelp'))}</button>
        <a class="vc-menu__item" role="menuitem" href="/change-password">${icon('icon-key')} ${escapeHtml(t('menuPassword'))}</a>
        ${canAdmin ? `<a class="vc-menu__item" role="menuitem" href="/admin">${icon('icon-dashboard')} ${escapeHtml(t('menuAdmin'))}</a>` : ''}
        <div class="vc-menu__divider" role="separator"></div>
        <button type="button" class="vc-menu__item vc-menu__item--danger" role="menuitem" onclick="logout()">${icon('icon-logout')} ${escapeHtml(t('menuLogout'))}</button>
      </div>
    </div>
  `
  updateHeaderBadges()
}

function updateHeaderBadges() {
  const setBadge = (id, count) => {
    const badge = document.getElementById(id)
    if (!badge) return
    badge.textContent = count > 0 ? String(count) : ''
    badge.hidden = count === 0
  }
  setBadge('fav-badge', favoriteCount())
  setBadge('dl-badge', downloadedIds().size)
  document.getElementById('favorites-toggle')?.setAttribute('aria-pressed', String(state.favoritesOnly))
  document.getElementById('downloads-toggle')?.setAttribute('aria-pressed', String(state.downloadsOnly))
}

function toggleAccountMenu() {
  const menu = document.getElementById('account-menu')
  if (!menu) return
  if (menu.hidden) {
    menu.hidden = false
    document.getElementById('account-trigger').setAttribute('aria-expanded', 'true')
    menu.querySelector('.vc-menu__item')?.focus()
  } else {
    closeAccountMenu()
  }
}

function closeAccountMenu() {
  const menu = document.getElementById('account-menu')
  if (!menu || menu.hidden) return
  menu.hidden = true
  document.getElementById('account-trigger')?.setAttribute('aria-expanded', 'false')
}

function onAccountMenuKeydown(event) {
  const items = Array.from(document.querySelectorAll('#account-menu .vc-menu__item'))
  const index = items.indexOf(document.activeElement)
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    items[(index + 1) % items.length]?.focus()
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    items[(index - 1 + items.length) % items.length]?.focus()
  } else if (event.key === 'Escape') {
    event.preventDefault()
    closeAccountMenu()
    document.getElementById('account-trigger')?.focus()
  }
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
      <p>${escapeHtml(t('loadError'))}</p>
      <button class="vc-btn vc-btn--primary" onclick="window.location.reload()" style="margin-top: var(--space-3);">${escapeHtml(t('retry'))}</button>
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

  let brands, materialTypes, assets, kits
  try {
    ;[brands, materialTypes, assets, kits] = await Promise.all([
      api.getBrands(),
      api.getMaterialTypes(),
      api.getAssets(),
      api.getKits().catch(() => []),
    ])
  } catch (error) {
    console.error('❌ Failed to load catalog data:', error)
    renderLoadError()
    return
  }

  state.brands = brands
  state.materialTypes = materialTypes
  state.allAssets = assets
  state.kits = kits
  brands.forEach((b) => state.brandsById.set(b.id, b))
  materialTypes.forEach((mt) => state.materialTypesById.set(mt.id, mt))
  assets.forEach((a) => state.assetsById.set(a.id, a))

  // "Tipo de archivo" groups files by kind (see FILE_KINDS) and lists the
  // actual formats inside each one ("PPTX", "AI · PSB").
  const kinds = new Map()
  const languages = new Map()
  assets.forEach((a) => {
    const info = fileInfo(a)
    if (!kinds.has(info.kind)) kinds.set(info.kind, { count: 0, exts: new Set() })
    const entry = kinds.get(info.kind)
    entry.count++
    if (info.ext) entry.exts.add(info.ext.toUpperCase())
    const code = assetLanguage(a)
    if (code) languages.set(code, (languages.get(code) || 0) + 1)
  })
  state.fileTypeFacets = Array.from(kinds.entries()).map(([id, { count, exts }]) => {
    const def = FILE_KIND_BY_ID.get(id)
    return { id, count, icon: def.icon, color: def.color, hint: Array.from(exts).sort().join(' · ') }
  })
  state.languageFacets = Array.from(languages.entries()).map(([id, count]) => ({ id, count }))

  // Deep links from /brand-v2/:name and /category-v2/:name.
  if (window.BRAND_FILTER) {
    const match = brands.find((b) => b.name === window.BRAND_FILTER || b.display_name === window.BRAND_FILTER)
    if (match) state.selectedBrandIds.add(match.id)
  }
  if (window.CATEGORY_FILTER) {
    const match = materialTypes.find((mt) => mt.name === window.CATEGORY_FILTER || mt.display_name === window.CATEGORY_FILTER || mt.display_name_es === window.CATEGORY_FILTER)
    if (match) state.selectedMaterialTypeIds.add(match.id)
  }
  buildSearchIndex()
  buildVocabulary()
  const pendingAssetId = readUrlState()
  applyDefaultLanguages()
  state.searchTokens = parseQuery(state.searchQuery)
  if (!state.sortExplicit) state.sort = state.searchTokens.length ? 'relevance' : 'recent'

  state.loaded = true
  renderHeaderBar()
  renderHero()
  renderToolbar()
  renderFilterPanel()
  document.getElementById('search-input').value = state.searchQuery
  filterOptionsBySearch()
  applyFilters()

  if (state.kitSlug && !currentKit()) {
    state.kitSlug = null
    applyFilters()
    showToast(t('kitNotFound'))
  }
  if (pendingAssetId && state.assetsById.has(pendingAssetId)) openQuickLook(pendingAssetId)
  renderViewAsBanner()
  loadActivity()
}

// Rails data loads after the grid is on screen, so it never delays it.
async function loadActivity() {
  const [activity, popular] = await Promise.all([
    api.getMyActivity().catch(() => null),
    api.getPopularDownloads().catch(() => null),
    syncAccountState(),
  ])
  if (activity) {
    // Keep anything downloaded in the meantime (already added locally).
    const local = state.myDownloads.filter((d) => !(activity.downloads || []).some((s) => Number(s.asset_id) === Number(d.asset_id)))
    state.myDownloads = [...local, ...(activity.downloads || [])]
    state.serverViews = activity.views || []
  }
  if (popular) state.popular = { period: popular.period, items: popular.items || [] }
  updateHeaderBadges()
  if (state.downloadsOnly) applyFilters()
  else renderRails()
}

// ============================================
// Rails — "Lo más descargado este mes", "Vistos recientemente" and
// "Tus descargas". Shown while browsing; hidden as soon as a search or
// filter is active so results come first.
// ============================================
function relativeDay(value) {
  const time = parseDate(value)
  if (time === null) return ''
  const days = Math.floor((Date.now() - time) / 86400000)
  if (days <= 0) return t('today')
  if (days === 1) return t('yesterday')
  if (days < 7) return t('daysAgo', days)
  if (days < 30) return t('weeksAgo', Math.floor(days / 7))
  return t('onDate', formatDate(value))
}

// This browser's list is the freshest; the server's covers other devices.
function recentViewEntries() {
  const merged = new Map()
  ;[...state.serverViews, ...readJson('v2_recent_views', [])].forEach((entry) => {
    const id = Number(entry.asset_id)
    const time = parseDate(entry.last_at) || 0
    if (!state.assetsById.has(id)) return
    if (!merged.has(id) || merged.get(id).time < time) merged.set(id, { id, time, last_at: entry.last_at })
  })
  return Array.from(merged.values()).sort((a, b) => b.time - a.time).slice(0, 12)
}

function railCard(asset, meta, rank) {
  const src = previewSourceFor(asset)
  return `
    <button type="button" class="vc-rail-card" onclick="openQuickLook(${asset.id})" title="${escapeHtml(assetTitle(asset))}">
      <span class="vc-rail-card__thumb"${src ? '' : ` style="${kindTint(asset)}"`}>
        ${src ? `<img src="${escapeHtml(src)}" alt="" loading="lazy" />` : kindPlaceholder(asset, '2rem')}
        ${rank ? `<span class="vc-rail-card__rank">${rank}</span>` : ''}
        <span class="vc-rail-card__type">${escapeHtml(extLabel(asset))}</span>
      </span>
      <span class="vc-rail-card__title">${escapeHtml(assetTitle(asset))}</span>
      <span class="vc-rail-card__meta">${escapeHtml(meta)}</span>
    </button>
  `
}

function railSection(id, title, iconId, cards) {
  return `
    <section class="vc-rail" aria-labelledby="rail-title-${id}">
      <header class="vc-rail__header">
        <h2 class="vc-rail__title" id="rail-title-${id}">${icon(iconId)} ${escapeHtml(title)}</h2>
        <div class="vc-rail__nav">
          <button type="button" class="vc-icon-btn" onclick="scrollRail('${id}', -1)" aria-label="${escapeHtml(t('scrollLeft'))}">${icon('icon-chevron-left')}</button>
          <button type="button" class="vc-icon-btn" onclick="scrollRail('${id}', 1)" aria-label="${escapeHtml(t('scrollRight'))}">${icon('icon-chevron-right')}</button>
        </div>
      </header>
      <div class="vc-rail__track" id="rail-${id}">${cards.join('')}</div>
    </section>
  `
}

function scrollRail(id, direction) {
  const track = document.getElementById(`rail-${id}`)
  if (track) track.scrollBy({ left: direction * track.clientWidth * 0.8, behavior: prefersReducedMotion ? 'auto' : 'smooth' })
}

function isBrowsing() {
  return !state.searchTokens.length && !activeFilterEntries().length && !state.newOnly && !state.favoritesOnly && !state.downloadsOnly && !state.kitSlug
}

function renderRails() {
  const container = document.getElementById('rails')
  if (!container || !state.loaded) return
  if (!isBrowsing()) {
    container.hidden = true
    return
  }

  const sections = []

  const fresh = sinceLastVisit()
  if (fresh.length) {
    sections.push(railSection('since', t('sinceLastVisit', fresh.length), 'icon-bolt', fresh.slice(0, 12).map((a) => railCard(a, formatDate(a.created_at)))))
  }

  const kits = state.kits.filter((k) => k.asset_ids.some((id) => state.assetsById.has(id)))
  if (kits.length) sections.push(railSection('kits', t('kitsRail'), 'icon-archive', kits.map(kitCard)))

  const popular = state.popular.items
    .map((item) => ({ asset: state.assetsById.get(Number(item.asset_id)), downloads: Number(item.downloads) || 0 }))
    .filter((item) => item.asset)
    .slice(0, 10)
  if (popular.length) {
    const month = new Date().toLocaleDateString(t('dateLocale'), { month: 'long' })
    const title = state.popular.period === 'month' ? t('popularMonth', month) : t('popular30')
    sections.push(railSection('popular', title, 'icon-sparkles', popular.map((item, i) => railCard(item.asset, t('nDownloads', item.downloads), i + 1))))
  }

  const views = recentViewEntries()
  if (views.length) {
    sections.push(railSection('views', t('recentViews'), 'icon-eye', views.map((v) => railCard(state.assetsById.get(v.id), t('viewedWhen', relativeDay(v.last_at))))))
  }

  const downloads = state.myDownloads
    .filter((d) => state.assetsById.has(Number(d.asset_id)))
    .slice(0, 12)
  if (downloads.length) {
    sections.push(railSection('downloads', t('yourDownloads'), 'icon-download', downloads.map((d) => railCard(
      state.assetsById.get(Number(d.asset_id)),
      t('downloadedWhen', relativeDay(d.last_at), Number(d.times) || 1),
    ))))
  }

  container.hidden = sections.length === 0
  container.innerHTML = sections.join('')
}

// ============================================
// Shareable URL state —
// ?q=&linea=&cat=&tipo=&idioma=&orden=&fav=&descargas=&nuevos=&asset=
// (checkAuth preserves pathname+search through /login, so a shared view
// survives the login round-trip too)
// ============================================
function readUrlState() {
  const params = new URLSearchParams(window.location.search)
  const list = (key) => (params.get(key) || '').split(',').map((v) => v.trim()).filter(Boolean)

  list('linea').map(Number).filter((id) => state.brandsById.has(id)).forEach((id) => state.selectedBrandIds.add(id))
  list('cat').map(Number).filter((id) => state.materialTypesById.has(id)).forEach((id) => state.selectedMaterialTypeIds.add(id))
  list('tipo').filter((id) => state.fileTypeFacets.some((f) => f.id === id)).forEach((id) => state.selectedFileTypes.add(id))
  list('idioma').map((c) => c.toUpperCase()).filter((id) => state.languageFacets.some((f) => f.id === id)).forEach((id) => state.selectedLanguages.add(id))
  if (params.get('q')) state.searchQuery = params.get('q').slice(0, 200)
  if (SORT_IDS.includes(params.get('orden'))) {
    state.sort = params.get('orden')
    state.sortExplicit = true
  }
  if (params.get('fav') === '1') state.favoritesOnly = true
  if (params.get('descargas') === '1') state.downloadsOnly = true
  if (params.get('nuevos') === '1') state.newOnly = true
  if (params.get('kit')) state.kitSlug = params.get('kit').slice(0, 80)
  const assetId = Number(params.get('asset'))
  return Number.isInteger(assetId) && assetId > 0 ? assetId : null
}

function currentViewParams({ includeAsset = true } = {}) {
  const params = new URLSearchParams()
  if (state.searchQuery) params.set('q', state.searchQuery)
  if (state.selectedBrandIds.size) params.set('linea', Array.from(state.selectedBrandIds).join(','))
  if (state.selectedMaterialTypeIds.size) params.set('cat', Array.from(state.selectedMaterialTypeIds).join(','))
  if (state.selectedFileTypes.size) params.set('tipo', Array.from(state.selectedFileTypes).join(','))
  if (state.selectedLanguages.size) params.set('idioma', Array.from(state.selectedLanguages).join(','))
  if (state.sortExplicit && state.sort !== 'recent') params.set('orden', state.sort)
  if (state.favoritesOnly) params.set('fav', '1')
  if (state.downloadsOnly) params.set('descargas', '1')
  if (state.newOnly) params.set('nuevos', '1')
  if (state.kitSlug) params.set('kit', state.kitSlug)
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
// Hero (greeting + the main search box) and toolbar
// ============================================
function renderHero() {
  const hero = document.getElementById('hero')
  if (!hero) return
  const user = currentUser()
  const firstName = String(user.name || '').trim().split(/\s+/)[0]
  const lineCount = state.brands.filter((b) => state.allAssets.some((a) => assetBrandIds(a).has(b.id))).length

  // Keep the (already bound) search box element across re-renders.
  const searchBlock = document.querySelector('.vc-filters__search')
  const intro = hero.querySelector('.vc-hero__intro')
  intro.innerHTML = `
    <h1 class="vc-hero__title">${escapeHtml(t('hello', firstName))}</h1>
    <p class="vc-hero__subtitle">${t('heroSubtitle', state.allAssets.length, lineCount)}</p>
  `

  // A few one-click starting points taken from the real catalogue.
  const examples = []
  const topLine = state.brands
    .map((b) => ({ b, n: countAssets((a) => assetBrandIds(a).has(b.id)) }))
    .sort((a, b) => b.n - a.n)[0]
  if (topLine && topLine.n) examples.push(topLine.b.display_name)
  const topKind = [...state.fileTypeFacets].filter((f) => f.id !== 'otro').sort((a, b) => b.count - a.count)[1]
  if (topKind) examples.push(kindName(topKind.id).replace(/\s*\(.*\)$/, '').toLowerCase())
  const topCategory = state.materialTypes
    .map((mt) => ({ mt, n: countAssets((a) => assetCategoryIds(a).includes(mt.id)) }))
    .sort((a, b) => b.n - a.n)[0]
  if (topCategory && topCategory.n) examples.push(mtName(topCategory.mt))

  const slot = document.getElementById('hero-search')
  if (searchBlock && searchBlock.parentElement !== slot) slot.prepend(searchBlock)
  slot.querySelector('.vc-hero__hints')?.remove()
  if (examples.length) {
    slot.insertAdjacentHTML('beforeend', `
      <div class="vc-hero__hints">
        <span>${escapeHtml(t('heroTry'))}</span>
        ${examples.map((ex) => `<button type="button" class="vc-hero__hint" onclick="setSearchQuery(${escapeHtml(JSON.stringify(ex))}, { commit: true })">${escapeHtml(ex)}</button>`).join('')}
      </div>
    `)
  }
}

function favoriteCount() {
  let count = 0
  state.favorites.forEach((id) => { if (state.assetsById.has(id)) count++ })
  return count
}

function renderToolbar() {
  const toolbar = document.getElementById('toolbar')
  if (!toolbar) return
  toolbar.innerHTML = `
    <p class="vc-toolbar__summary" id="toolbar-summary" aria-live="polite"></p>
    <div class="vc-toolbar__actions">
      <label class="vc-select">
        <span>${escapeHtml(t('sortLabel'))}</span>
        <select id="sort-select" onchange="setSort(this.value)">
          ${SORT_IDS.map((id) => `<option value="${id}">${escapeHtml(t(`sort_${id}`))}</option>`).join('')}
        </select>
      </label>
      <div class="vc-segmented" role="group" aria-label="${escapeHtml(t('viewType'))}">
        <button type="button" data-view="grid" onclick="setView('grid')" title="${escapeHtml(t('gridView'))}" aria-label="${escapeHtml(t('gridView'))}">${icon('icon-grid')}</button>
        <button type="button" data-view="list" onclick="setView('list')" title="${escapeHtml(t('listView'))}" aria-label="${escapeHtml(t('listView'))}">${icon('icon-list')}</button>
      </div>
      <button type="button" class="vc-btn vc-btn--ghost vc-btn--sm" id="select-toggle" aria-pressed="${state.selectMode}" onclick="toggleSelectMode()" title="${escapeHtml(t('selectTitle'))}">
        ${icon('icon-check')} <span>${escapeHtml(t('select'))}</span>
      </button>
      <button type="button" class="vc-btn vc-btn--ghost vc-btn--sm" onclick="copyViewLink()" title="${escapeHtml(t('shareViewTitle'))}">
        ${icon('icon-link')} <span>${escapeHtml(t('shareView'))}</span>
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
    summary.textContent = t('noneMatch')
    return
  }
  const shown = Math.min(state.visibleCount, total)
  const forQuery = state.searchQuery ? t('forQuery', escapeHtml(state.searchQuery)) : ''
  summary.innerHTML = (shown < total ? t('showing', shown, total) : t('totalMaterials', total)) + forQuery
}

function setSort(sortId) {
  if (!SORT_IDS.includes(sortId)) return
  state.sort = sortId
  state.sortExplicit = true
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
// Filter panel (rebuilt from real data on load and on language change)
// ============================================
// Options with no materials the viewer can see are hidden (unless already
// selected, e.g. from a shared link), and every list is alphabetical,
// ignoring case and accents ("Pack HA" next to "PLUS", not after "PROTEOS").
function facetOptions(options, selectedSet) {
  return options
    .filter((opt) => opt.count > 0 || selectedSet.has(opt.id))
    .sort((a, b) => (a.id === 'otro') - (b.id === 'otro') || String(a.label).localeCompare(String(b.label), state.lang, { sensitivity: 'base', numeric: true }))
}

function renderFilterPanel() {
  renderGroup('options-linea', facetOptions(state.brands.map((b) => ({ id: b.id, label: b.display_name, count: countAssets((a) => assetBrandIds(a).has(b.id)) })), state.selectedBrandIds), state.selectedBrandIds, 'brand')
  renderGroup('options-categoria', facetOptions(state.materialTypes.map((mt) => ({ id: mt.id, label: mtName(mt), count: countAssets((a) => assetCategoryIds(a).includes(mt.id)), ...categoryStyle(mt) })), state.selectedMaterialTypeIds), state.selectedMaterialTypeIds, 'mt')
  renderGroup('options-tipo', facetOptions(state.fileTypeFacets.map((f) => ({ ...f, label: kindName(f.id) })), state.selectedFileTypes), state.selectedFileTypes, 'ft')
  renderGroup('options-idioma', facetOptions(state.languageFacets.map((f) => ({ id: f.id, label: languageName(f.id), count: f.count, code: languageShort(f.id) })), state.selectedLanguages), state.selectedLanguages, 'lang')
  expandGroupsWithSelection()
}

function expandGroupsWithSelection() {
  FILTER_GROUPS.forEach((g) => {
    if (selectedSetFor(g.kind).size > 0) setGroupExpanded(g.id, true)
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

// Every category of a material (v2: several per material; the first is the main one).
function assetCategoryIds(asset) {
  const ids = Array.isArray(asset.material_type_ids) && asset.material_type_ids.length ? asset.material_type_ids : asset.material_type_id ? [asset.material_type_id] : []
  return ids.map(Number)
}

function assetBrandIds(asset) {
  const ids = new Set()
  if (asset.brand_id) ids.add(asset.brand_id)
  if (Array.isArray(asset.brand_ids)) asset.brand_ids.forEach((id) => ids.add(id))
  return ids
}

function renderGroup(optionsContainerId, options, selectedSet, kind) {
  const container = document.getElementById(optionsContainerId)
  if (!container) return
  if (options.length === 0) {
    container.innerHTML = `<p style="font-size: var(--font-size-xs); color: var(--color-text-muted); padding: var(--space-1) var(--space-2);">${escapeHtml(t('noneInGroup'))}</p>`
    return
  }
  container.innerHTML = options.map((opt) => {
    const checked = selectedSet.has(opt.id)
    // File kinds get their icon and formats ("PPTX"); languages their code.
    const label = opt.icon
      ? `<span class="vc-filter-option__kind" style="color:${opt.color};background:color-mix(in srgb, ${opt.color} 12%, var(--gray-0));">${icon(opt.icon)}</span>
         <span class="vc-filter-option__text">${escapeHtml(opt.label)}${opt.hint ? ` <small>${escapeHtml(opt.hint)}</small>` : ''}</span>`
      : opt.code
        ? `<span class="vc-filter-option__code">${escapeHtml(opt.code)}</span> <span class="vc-filter-option__text">${escapeHtml(opt.label)}</span>`
        : escapeHtml(opt.label)
    return `
      <label class="vc-filter-option">
        <input type="checkbox" id="cb-${kind}-${escapeHtml(String(opt.id))}" data-kind="${kind}" data-id="${escapeHtml(String(opt.id))}" ${checked ? 'checked' : ''} onchange="toggleFilterValue(this)" />
        ${label} <span class="vc-filter-option__count">${opt.count}</span>
      </label>
    `
  }).join('')
}

function selectedSetFor(kind) {
  if (kind === 'brand') return state.selectedBrandIds
  if (kind === 'mt') return state.selectedMaterialTypeIds
  if (kind === 'lang') return state.selectedLanguages
  return state.selectedFileTypes
}

function parseFilterId(kind, rawId) {
  return kind === 'ft' || kind === 'lang' ? String(rawId) : Number(rawId)
}

function syncCheckboxes() {
  document.querySelectorAll('.vc-filter-group input[type="checkbox"]').forEach((cb) => {
    cb.checked = selectedSetFor(cb.dataset.kind).has(parseFilterId(cb.dataset.kind, cb.dataset.id))
  })
}

function toggleFilterValue(checkbox) {
  if (checkbox.dataset.kind === 'lang') rememberLanguageChoice()
  const set = selectedSetFor(checkbox.dataset.kind)
  const id = parseFilterId(checkbox.dataset.kind, checkbox.dataset.id)
  if (checkbox.checked) set.add(id)
  else set.delete(id)
  applyFilters({ animate: true })
}

function removeActiveFilter(kind, rawId) {
  if (kind === 'lang') rememberLanguageChoice()
  selectedSetFor(kind).delete(parseFilterId(kind, rawId))
  syncCheckboxes()
  applyFilters({ animate: true })
}

// "Show me only this": used by the quick look's line/category chips, the
// autocomplete and the command palette.
function setOnlyFilter(kind, rawId) {
  if (kind === 'lang') rememberLanguageChoice()
  const set = selectedSetFor(kind)
  set.clear()
  set.add(parseFilterId(kind, rawId))
  syncCheckboxes()
  setGroupExpanded(GROUP_FOR_KIND[kind], true)
  applyFilters({ animate: true })
}

function clearFilters() {
  rememberLanguageChoice()
  state.selectedBrandIds.clear()
  state.selectedMaterialTypeIds.clear()
  state.selectedFileTypes.clear()
  state.selectedLanguages.clear()
  state.favoritesOnly = false
  state.downloadsOnly = false
  state.newOnly = false
  state.kitSlug = null
  document.getElementById('search-input').value = ''
  updateSearchState('')
  closeSuggest()
  syncCheckboxes()
  filterOptionsBySearch()
  updateHeaderBadges()
  applyFilters({ animate: true })
}

// Keep the search, drop everything else ("Buscar en todo el catálogo").
function searchEverywhere() {
  state.selectedBrandIds.clear()
  state.selectedMaterialTypeIds.clear()
  state.selectedFileTypes.clear()
  state.selectedLanguages.clear()
  state.favoritesOnly = false
  state.downloadsOnly = false
  state.newOnly = false
  syncCheckboxes()
  updateHeaderBadges()
  applyFilters({ animate: true })
}

function toggleFavoritesOnly(force) {
  state.favoritesOnly = typeof force === 'boolean' ? force : !state.favoritesOnly
  if (state.favoritesOnly) state.downloadsOnly = false
  updateHeaderBadges()
  applyFilters({ animate: true })
}

function toggleDownloadsOnly(force) {
  state.downloadsOnly = typeof force === 'boolean' ? force : !state.downloadsOnly
  if (state.downloadsOnly) state.favoritesOnly = false
  updateHeaderBadges()
  applyFilters({ animate: true })
}

function toggleNewOnly(force) {
  state.newOnly = typeof force === 'boolean' ? force : !state.newOnly
  if (state.newOnly) {
    state.sort = 'recent'
    const select = document.getElementById('sort-select')
    if (select) select.value = 'recent'
  }
  applyFilters({ animate: true })
}

function toggleFavorite(assetId) {
  if (state.viewAs) {
    showToast(t('readOnlyViewAs'))
    return
  }
  const isFav = state.favorites.has(assetId)
  if (isFav) state.favorites.delete(assetId)
  else state.favorites.add(assetId)
  storageSet('v2_favorites', JSON.stringify(Array.from(state.favorites)))
  api.setFavorite(assetId, !isFav).catch(() => showToast(t('favSyncFailed')))

  document.querySelectorAll(`[data-fav-for="${assetId}"]`).forEach((btn) => {
    btn.setAttribute('aria-pressed', String(!isFav))
    btn.querySelector('svg').classList.toggle('vc-icon--fill', !isFav)
  })
  updateHeaderBadges()
  showToast(t(isFav ? 'removedFav' : 'savedFav'))
  if (state.favoritesOnly && isFav) applyFilters({ animate: true })
}

// ---- Search: filters the grid, surfaces matching filter options, and
// drives the autocomplete dropdown ----
let searchDebounce = null

function updateSearchState(raw) {
  state.searchQuery = raw.trim()
  state.searchTokens = parseQuery(state.searchQuery)
  if (!state.sortExplicit) {
    state.sort = state.searchTokens.length ? 'relevance' : 'recent'
    const select = document.getElementById('sort-select')
    if (select) select.value = state.sort
  }
}

function onSearchInput() {
  const input = document.getElementById('search-input')
  updateSearchState(input.value)
  filterOptionsBySearch()
  clearTimeout(searchDebounce)
  searchDebounce = setTimeout(() => {
    applyFilters()
    if (document.activeElement === input) {
      if (isSuggestOpen()) renderSuggest()
      else openSuggest()
    }
  }, 120)
}

function setSearchQuery(text, { commit = false, keepOpen = false } = {}) {
  clearTimeout(searchDebounce)
  const input = document.getElementById('search-input')
  input.value = text
  updateSearchState(text)
  filterOptionsBySearch()
  applyFilters()
  if (commit) {
    saveRecentSearch(text)
    closeSuggest()
  } else if (keepOpen) {
    input.focus()
    input.setSelectionRange(input.value.length, input.value.length)
    if (isSuggestOpen()) renderSuggest()
    else openSuggest()
  } else {
    closeSuggest()
  }
}

function commitSearch() {
  setSearchQuery(document.getElementById('search-input').value, { commit: true })
  const toolbar = document.getElementById('toolbar')
  if (toolbar && state.filtered.length) {
    const top = toolbar.getBoundingClientRect().top
    if (top < 0 || top > window.innerHeight * 0.6) toolbar.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'start' })
  }
}

// An option stays visible if any typed word matches it, so "veluria
// redes" keeps VELURIA under Línea and Redes Sociales under Categoría.
function filterOptionsBySearch() {
  const tokens = state.searchTokens
  document.querySelectorAll('.vc-filter-group').forEach((group) => {
    let anyMatch = false
    group.querySelectorAll('.vc-filter-option').forEach((option) => {
      const words = tokenize(option.textContent)
      const match = !tokens.length || tokens.some((token) => matchField(token, words, token.length >= 4) > 0)
      option.classList.toggle('is-hidden', !match)
      if (match) anyMatch = true
    })
    group.classList.toggle('has-no-match', tokens.length > 0 && !anyMatch)
    if (tokens.length && anyMatch) setGroupExpanded(group.id, true)
  })
}

// ============================================
// Search box autocomplete — recent searches, word completions (Tab),
// matching materials (opens quick look), matching filters, and a
// "see all results" row. Rendered in a fixed layer so nothing clips it.
// ============================================
let suggestItems = []
let suggestIndex = -1
let suggestBlurTimer = null

function suggestBox() {
  return document.getElementById('search-suggest')
}

function isSuggestOpen() {
  const box = suggestBox()
  return !!box && !box.hidden
}

function positionSuggest() {
  const box = suggestBox()
  if (!box || box.hidden) return
  const rect = document.getElementById('search-input').getBoundingClientRect()
  const width = Math.min(Math.max(rect.width, 400), window.innerWidth - 16)
  box.style.width = `${width}px`
  box.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))}px`
  box.style.top = `${rect.bottom + 6}px`
  box.style.maxHeight = `${Math.max(220, window.innerHeight - rect.bottom - 24)}px`
}

function openSuggest() {
  const box = suggestBox()
  if (!box || !state.loaded) return
  box.hidden = false
  document.getElementById('search-input').setAttribute('aria-expanded', 'true')
  renderSuggest()
}

function closeSuggest() {
  const box = suggestBox()
  if (!box) return
  box.hidden = true
  suggestIndex = -1
  const input = document.getElementById('search-input')
  input.setAttribute('aria-expanded', 'false')
  input.removeAttribute('aria-activedescendant')
}

function recentSearches() {
  return readJson('v2_recent_searches', []).filter((term) => typeof term === 'string').slice(0, 6)
}

function saveRecentSearch(term) {
  const clean = String(term || '').trim()
  if (clean.length < 2) return
  const list = [clean, ...recentSearches().filter((x) => normalizeText(x) !== normalizeText(clean))].slice(0, 6)
  storageSet('v2_recent_searches', JSON.stringify(list))
}

function removeRecentSearch(term) {
  storageSet('v2_recent_searches', JSON.stringify(recentSearches().filter((x) => x !== term)))
  renderSuggest()
}

function buildSuggestItems(raw) {
  const query = raw.trim()
  const items = []

  if (!query) {
    recentSearches().forEach((term) => items.push({
      group: t('recentSearches'), icon: 'icon-clock', label: term, removable: true,
      run: () => setSearchQuery(term, { commit: true }),
    }))
    state.materialTypes
      .map((mt) => ({ mt, count: countAssets((a) => assetCategoryIds(a).includes(mt.id)) }))
      .filter((r) => r.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 4)
      .forEach(({ mt, count }) => items.push({
        group: t('exploreCategory'), icon: categoryStyle(mt).icon, iconColor: categoryStyle(mt).color, label: mtName(mt), hint: t('nMaterials', count),
        run: () => { closeSuggest(); setOnlyFilter('mt', mt.id) },
      }))
    return items
  }

  const tokens = state.searchTokens
  completionsFor(raw).forEach((text) => {
    const typed = raw.length
    const extendsTyped = normalizeText(text).startsWith(normalizeText(raw))
    items.push({
      group: t('suggestions'), icon: 'icon-search', label: text, completion: true,
      labelHtml: extendsTyped ? `${escapeHtml(text.slice(0, typed))}<strong>${escapeHtml(text.slice(typed))}</strong>` : `<strong>${escapeHtml(text)}</strong>`,
      run: () => setSearchQuery(`${text} `, { keepOpen: true }),
    })
  })

  state.filtered.slice(0, 5).forEach((asset) => {
    const brand = state.brandsById.get(asset.brand_id)
    items.push({
      group: t('materials'), thumb: previewSourceFor(asset), icon: fileInfo(asset).icon, iconColor: fileInfo(asset).color,
      label: assetTitle(asset), labelHtml: highlightTokens(assetTitle(asset), tokens),
      hint: [extLabel(asset), brand && brand.display_name, formatFileSize(asset.file_size)].filter(Boolean).join(' · '),
      run: () => { saveRecentSearch(query); closeSuggest(); openQuickLook(asset.id) },
    })
  })

  filterSuggestions(tokens).slice(0, 3).forEach((f) => items.push({
    group: t('filterBy'), icon: f.icon, iconColor: f.color || undefined, label: f.label,
    labelHtml: `${escapeHtml(t(`kindLabel_${f.kind}`))}: <strong>${highlightTokens(f.label, tokens)}</strong>`,
    hint: t('nMaterials', f.count),
    run: () => {
      document.getElementById('search-input').value = ''
      updateSearchState('')
      filterOptionsBySearch()
      closeSuggest()
      setOnlyFilter(f.kind, f.id)
    },
  }))

  const total = state.filtered.length
  items.push({
    footer: true, icon: 'icon-return',
    label: total ? t('seeResults', total, query) : t('noResultsShort', query),
    run: () => commitSearch(),
  })
  return items
}

function renderSuggest() {
  const box = suggestBox()
  if (!box || box.hidden) return
  suggestItems = buildSuggestItems(document.getElementById('search-input').value)
  suggestIndex = -1
  if (!suggestItems.length) {
    closeSuggest()
    return
  }
  let lastGroup = null
  box.innerHTML = suggestItems.map((item, i) => {
    const header = item.group && item.group !== lastGroup ? `<div class="vc-suggest__group">${escapeHtml(item.group)}</div>` : ''
    lastGroup = item.group || lastGroup
    return `${header}
      <div class="vc-suggest__item${item.footer ? ' vc-suggest__item--footer' : ''}" id="suggest-item-${i}" role="option" aria-selected="false"
           onmousedown="event.preventDefault()" onclick="runSuggestItem(${i})" onmousemove="setSuggestIndex(${i})">
        <span class="vc-suggest__icon"${item.iconColor ? ` style="color:${item.iconColor};"` : ''}>${item.thumb ? `<img src="${escapeHtml(item.thumb)}" alt="" loading="lazy" />` : icon(item.icon)}</span>
        <span class="vc-suggest__text">
          <span class="vc-suggest__label">${item.labelHtml || escapeHtml(item.label)}</span>
          ${item.hint ? `<span class="vc-suggest__hint">${escapeHtml(item.hint)}</span>` : ''}
        </span>
        ${item.completion && i === suggestItems.findIndex((x) => x.completion) ? '<kbd class="vc-suggest__kbd">Tab</kbd>' : ''}
        ${item.removable ? `<button type="button" class="vc-suggest__remove" title="${escapeHtml(t('removeRecent'))}" aria-label="${escapeHtml(t('removeRecent'))}"
            onmousedown="event.preventDefault(); event.stopPropagation(); removeRecentSearch(${escapeHtml(JSON.stringify(item.label))})"
            onclick="event.stopPropagation()">${icon('icon-close')}</button>` : ''}
      </div>`
  }).join('')
  positionSuggest()
}

function setSuggestIndex(i) {
  if (i === suggestIndex) return
  document.getElementById(`suggest-item-${suggestIndex}`)?.setAttribute('aria-selected', 'false')
  suggestIndex = i
  const el = document.getElementById(`suggest-item-${i}`)
  if (el) {
    el.setAttribute('aria-selected', 'true')
    el.scrollIntoView({ block: 'nearest' })
    document.getElementById('search-input').setAttribute('aria-activedescendant', el.id)
  }
}

function runSuggestItem(i) {
  const item = suggestItems[i]
  if (item) item.run()
}

function onSearchKeydown(event) {
  const open = isSuggestOpen()
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    if (!open) openSuggest()
    else if (suggestItems.length) setSuggestIndex((suggestIndex + 1) % suggestItems.length)
  } else if (event.key === 'ArrowUp') {
    if (!open) return
    event.preventDefault()
    if (suggestItems.length) setSuggestIndex(suggestIndex <= 0 ? suggestItems.length - 1 : suggestIndex - 1)
  } else if (event.key === 'Enter') {
    event.preventDefault()
    if (open && suggestIndex >= 0) runSuggestItem(suggestIndex)
    else commitSearch()
  } else if (event.key === 'Tab' && !event.shiftKey && open) {
    const completion = suggestItems.find((item) => item.completion)
    if (completion) {
      event.preventDefault()
      completion.run()
    }
  } else if (event.key === 'Escape') {
    if (open) {
      event.preventDefault()
      closeSuggest()
    } else if (event.target.value) {
      event.preventDefault()
      setSearchQuery('')
    }
  }
}

function bindSearchBox() {
  const input = document.getElementById('search-input')
  if (!input) return
  input.setAttribute('placeholder', t('searchPlaceholder'))
  input.setAttribute('autocomplete', 'off')
  input.setAttribute('spellcheck', 'false')
  input.setAttribute('role', 'combobox')
  input.setAttribute('aria-autocomplete', 'list')
  input.setAttribute('aria-controls', 'search-suggest')
  input.setAttribute('aria-expanded', 'false')
  document.body.insertAdjacentHTML('beforeend', `<div class="vc-suggest" id="search-suggest" role="listbox" aria-label="${escapeHtml(t('suggestAria'))}" hidden></div>`)

  input.addEventListener('keydown', onSearchKeydown)
  input.addEventListener('focus', () => {
    clearTimeout(suggestBlurTimer)
    openSuggest()
  })
  input.addEventListener('blur', () => {
    suggestBlurTimer = setTimeout(() => {
      closeSuggest()
      if (state.searchQuery.length >= 2 && state.filtered.length) saveRecentSearch(state.searchQuery)
    }, 150)
  })
  window.addEventListener('resize', positionSuggest)
  window.addEventListener('scroll', positionSuggest, { passive: true })
}

// ============================================
// Core filtering + sorting (real data, client-side)
// ============================================
function computeFiltered() {
  const tokens = state.searchTokens
  const rawNorm = normalizeText(state.searchQuery)
  const mine = state.downloadsOnly ? downloadedIds() : null
  const kit = currentKit()
  const kitOrder = kit ? new Map(kit.asset_ids.map((id, i) => [id, i])) : null
  state.scores = new Map()
  const filtered = state.allAssets.filter((asset) => {
    if (!passesFilters(asset, mine, kitOrder)) return false
    if (tokens.length) {
      const score = scoreAsset(asset, tokens, rawNorm)
      if (score <= 0) return false
      state.scores.set(asset.id, score)
    }
    return true
  })
  sortFiltered(filtered, tokens, kitOrder)
}

// Every filter except the search box.
function passesFilters(asset, mine = state.downloadsOnly ? downloadedIds() : null, kitOrder = null) {
    if (state.selectedBrandIds.size > 0) {
      const ids = assetBrandIds(asset)
      if (!Array.from(state.selectedBrandIds).some((id) => ids.has(id))) return false
    }
    if (state.selectedMaterialTypeIds.size > 0 && !assetCategoryIds(asset).some((id) => state.selectedMaterialTypeIds.has(id))) return false
    if (state.selectedFileTypes.size > 0 && !state.selectedFileTypes.has(fileInfo(asset).kind)) return false
    if (state.selectedLanguages.size > 0 && !state.selectedLanguages.has(assetLanguage(asset))) return false
    if (state.favoritesOnly && !state.favorites.has(asset.id)) return false
    if (mine && !mine.has(asset.id)) return false
    if (state.newOnly && !isNewAsset(asset)) return false
    if (kitOrder && !kitOrder.has(asset.id)) return false
    return true
}

function sortFiltered(filtered, tokens, kitOrder) {
  const time = (a) => parseDate(a.created_at) || 0
  const lastDownload = new Map(state.myDownloads.map((d) => [Number(d.asset_id), parseDate(d.last_at) || 0]))
  const sorters = {
    relevance: (a, b) => (state.scores.get(b.id) || 0) - (state.scores.get(a.id) || 0) || time(b) - time(a),
    recent: (a, b) => time(b) - time(a),
    oldest: (a, b) => time(a) - time(b),
    az: (a, b) => assetTitle(a).localeCompare(assetTitle(b), state.lang, { sensitivity: 'base' }),
    size: (a, b) => (b.file_size || 0) - (a.file_size || 0),
    // "Mis descargas" without an explicit sort: most recently downloaded first.
    downloaded: (a, b) => (lastDownload.get(b.id) || 0) - (lastDownload.get(a.id) || 0),
    // A kit without an explicit sort keeps marketing's order.
    kit: (a, b) => kitOrder.get(a.id) - kitOrder.get(b.id),
  }
  let sortId = state.sort === 'relevance' && !tokens.length ? 'recent' : state.sort
  if (state.downloadsOnly && !state.sortExplicit && !tokens.length) sortId = 'downloaded'
  if (kitOrder && !state.sortExplicit && !tokens.length) sortId = 'kit'
  state.filtered = filtered.sort(sorters[sortId] || sorters.recent)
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
    renderRails()
    renderKitBanner()
    renderSelectionBar()
  }
  if (animate) withTransition(update)
  else update()
  writeUrlState()
}

function updateGroupBadges() {
  let total = 0
  FILTER_GROUPS.forEach((g) => {
    const size = selectedSetFor(g.kind).size
    total += size
    const badge = document.getElementById(g.badge)
    if (badge) badge.textContent = size || ''
  })
  const toggleLabel = document.querySelector('.vc-filters__toggle-label')
  if (toggleLabel) toggleLabel.textContent = t('showFilters', total)
}

// The panel's "N resultados" pill repeated the count already shown in the
// hero and toolbar, so it's removed rather than kept in sync.
function renderResultCount() {
  document.getElementById('result-count')?.remove()
}

function activeFilterEntries() {
  const entries = []
  state.selectedBrandIds.forEach((id) => entries.push({ kind: 'brand', id, label: state.brandsById.get(id)?.display_name || String(id) }))
  state.selectedMaterialTypeIds.forEach((id) => entries.push({ kind: 'mt', id, label: mtName(state.materialTypesById.get(id)) || String(id) }))
  state.selectedFileTypes.forEach((id) => entries.push({ kind: 'ft', id, label: kindName(id) }))
  state.selectedLanguages.forEach((id) => entries.push({ kind: 'lang', id, label: languageName(id) }))
  return entries
}

function renderActiveChips() {
  const container = document.getElementById('active-filters')
  const entries = activeFilterEntries()
  const extras = []
  if (state.searchQuery) extras.push({ label: `“${state.searchQuery}”`, onclick: "document.getElementById('search-input').value='';onSearchInput()" })
  if (state.newOnly) extras.push({ label: t('onlyNew'), onclick: 'toggleNewOnly(false)' })
  if (state.favoritesOnly) extras.push({ label: t('onlyFavs'), onclick: 'toggleFavoritesOnly(false)' })
  if (state.downloadsOnly) extras.push({ label: t('onlyDownloads'), onclick: 'toggleDownloadsOnly(false)' })
  if (currentKit()) extras.push({ label: t('onlyKit', kitTitle(currentKit())), onclick: 'exitKit()' })

  if (!entries.length && !extras.length) {
    container.style.display = 'none'
    container.innerHTML = ''
    return
  }
  container.style.display = 'flex'
  const close = icon('icon-close')
  const removeTitle = escapeHtml(t('removeFilter'))
  const chips = entries.map((e) => `
    <button type="button" class="vc-active-chip" onclick="removeActiveFilter('${e.kind}', '${escapeHtml(String(e.id))}')" title="${removeTitle}">
      ${escapeHtml(e.label)} ${close}
    </button>
  `).concat(extras.map((x) => `
    <button type="button" class="vc-active-chip vc-active-chip--accent" onclick="${x.onclick}" title="${removeTitle}">
      ${escapeHtml(x.label)} ${close}
    </button>
  `))
  chips.push(`<button type="button" class="vc-active-chip vc-active-chip--clear" onclick="clearFilters()">${escapeHtml(t('clearAll'))}</button>`)
  container.innerHTML = chips.join('')
}

// ============================================
// Grid + infinite scroll
// ============================================
function renderGrid() {
  const grid = document.getElementById('asset-grid')
  if (state.filtered.length === 0) {
    const otherFilters = activeFilterEntries().length > 0 || state.newOnly || state.favoritesOnly || state.downloadsOnly
    const hasFilters = otherFilters || state.searchQuery
    const suggestion = state.searchQuery ? correctedQuery(state.searchTokens) : null
    const similar = state.searchQuery ? similarAssets(state.searchTokens) : []
    const message = state.favoritesOnly && favoriteCount() === 0
      ? escapeHtml(t('noFavsYet'))
      : state.downloadsOnly && downloadedIds().size === 0
        ? escapeHtml(t('noDownloadsYet'))
        : state.searchQuery
          ? t('noResultsFor', escapeHtml(state.searchQuery), otherFilters)
          : escapeHtml(t('noResults'))
    const suggestionButton = suggestion
      ? `<button type="button" class="vc-didyoumean" onclick="setSearchQuery(${escapeHtml(JSON.stringify(suggestion))}, { commit: true })">${escapeHtml(suggestion)}</button>`
      : ''
    grid.innerHTML = `
      <div class="vc-empty${similar.length ? ' vc-empty--compact' : ''}" style="grid-column: 1 / -1;">
        <div class="vc-empty__icon">${icon(state.favoritesOnly ? 'icon-heart' : state.downloadsOnly ? 'icon-download' : 'icon-search')}</div>
        <p>${message}</p>
        ${suggestion ? `<p class="vc-empty__hint">${t('didYouMean', suggestionButton)}</p>` : ''}
        <div class="vc-empty__actions">
          ${state.searchQuery && otherFilters ? `<button class="vc-btn vc-btn--primary" onclick="searchEverywhere()">${escapeHtml(t('searchEverywhere'))}</button>` : ''}
          ${hasFilters ? `<button class="vc-btn vc-btn--ghost" onclick="clearFilters()">${escapeHtml(t('clearFilters'))}</button>` : ''}
        </div>
      </div>
      ${similar.length ? `<h2 class="vc-similar__title" style="grid-column: 1 / -1;">${escapeHtml(t('similarTitle'))}</h2>${similar.map(renderCard).join('')}` : ''}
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

// Labels marketing puts on a material (Destacado, Nuevo, Oferta, IA…), in
// their own colours, as on the current platform.
function assetLabels(asset) {
  return Array.isArray(asset.labels) ? asset.labels.filter((l) => l && l.name) : []
}
function hasNewLabel(asset) {
  return assetLabels(asset).some((l) => /^(nuevo|new)$/i.test(String(l.name).trim()))
}
function labelBadges(asset, cls) {
  return assetLabels(asset).map((l) => `<span class="${cls}" style="background:${escapeHtml(l.color || '#002245')};color:${escapeHtml(l.text_color || '#fff')}">${escapeHtml(l.name)}</span>`).join('')
}

function renderCard(asset) {
  const brand = state.brandsById.get(asset.brand_id)
  const materialType = state.materialTypesById.get(asset.material_type_id)
  const previewSrc = previewSourceFor(asset)
  const isFav = state.favorites.has(asset.id)
  const title = assetTitle(asset)
  const langCode = assetLanguage(asset)
  const isSelected = state.selectMode && state.selected.has(asset.id)

  return `
    <article class="vc-card${isSelected ? ' is-selected' : ''}" data-card-for="${asset.id}" style="view-transition-name: asset-${asset.id};">
      ${state.selectMode ? `<button type="button" class="vc-card__select" data-select-for="${asset.id}" aria-pressed="${isSelected}" onclick="toggleSelected(${asset.id})" aria-label="${escapeHtml(t('selectAria', title))}">${icon('icon-check')}</button>` : ''}
      <button type="button" class="vc-card__preview" onclick="onCardPreview(${asset.id})" aria-label="${escapeHtml(state.selectMode ? t('selectAria', title) : t('quickLookAria', title))}" style="${previewSrc ? '' : kindTint(asset)}">
        ${previewSrc
          ? `<img src="${escapeHtml(previewSrc)}" alt="" loading="lazy" decoding="async" onload="this.classList.add('is-loaded')" onerror="this.classList.add('is-loaded')" />`
          : kindPlaceholder(asset)}
        <span class="vc-card__badges">
          <span class="vc-card__filetype">${escapeHtml(extLabel(asset))}</span>
          ${langCode && langCode !== 'MUL' ? `<span class="vc-card__lang" title="${escapeHtml(languageName(langCode))}">${escapeHtml(languageShort(langCode))}</span>` : ''}
          ${asset.visibility === 'private' ? `<span class="vc-card__private">${icon('icon-key')} ${escapeHtml(t('privateBadge'))}</span>` : ''}
          ${isNewAsset(asset) && !hasNewLabel(asset) ? `<span class="vc-card__new">${icon('icon-sparkles')} ${escapeHtml(t('newBadge'))}</span>` : ''}
        </span>
        ${assetLabels(asset).length ? `<span class="vc-card__labels">${labelBadges(asset, 'vc-label')}</span>` : ''}
        <span class="vc-card__hint">${icon('icon-eye')} ${escapeHtml(t('quickLook'))}</span>
      </button>
      <button type="button" class="vc-card__favorite" data-fav-for="${asset.id}" aria-pressed="${isFav}" onclick="toggleFavorite(${asset.id})" title="${escapeHtml(t('favorite'))}" aria-label="${escapeHtml(t('favorite'))}">
        <svg class="vc-icon ${isFav ? 'vc-icon--fill' : ''}" aria-hidden="true"><use href="#icon-heart"></use></svg>
      </button>
      <div class="vc-card__body">
        <h3 class="vc-card__title"><button type="button" class="vc-card__title-btn" onclick="openQuickLook(${asset.id})">${highlightTokens(title, state.searchTokens)}</button></h3>
        <div class="vc-card__meta">
          ${brand ? `<span class="vc-chip">${escapeHtml(brand.display_name)}</span>` : ''}
          ${materialType ? `<span class="vc-chip vc-chip--category"><span style="color:${categoryStyle(materialType).color};">${icon(categoryStyle(materialType).icon)}</span>${escapeHtml(mtName(materialType))}</span>` : ''}
        </div>
        <div class="vc-card__footer">
          <span class="vc-card__size">${formatFileSize(asset.file_size)}</span>
          <a class="vc-btn vc-btn--icon vc-btn--ghost" href="${escapeHtml(asset.file_url)}" download title="${escapeHtml(t('download'))}" aria-label="${escapeHtml(t('downloadAria', title))}" onclick="trackDownload(${asset.id})">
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
    sentinel.textContent = t('endOfList')
  } else {
    sentinel.style.display = 'flex'
    sentinel.classList.remove('vc-scroll-sentinel--end')
    sentinel.innerHTML = `<div class="vc-spinner"></div> ${escapeHtml(t('loadingMore'))}`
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
  recordView(assetId)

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
  if (!drawer || drawer.hidden) return
  drawer.classList.remove('is-open')
  state.openAssetId = null
  document.body.classList.remove('vc-no-scroll')
  writeUrlState()
  quickLookCloseTimer = setTimeout(() => {
    drawer.hidden = true
    const body = document.getElementById('ql-body')
    if (body) body.innerHTML = '' // stops any playing video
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
  if (normalizeFileType(asset.file_type).includes('pdf')) return `<iframe src="${url}#view=FitH" title="${escapeHtml(t('pdfPreview'))}" loading="lazy"></iframe>`
  return `
    <div class="vc-ql__placeholder">
      ${kindPlaceholder(asset, '3rem')}
      <span>${escapeHtml(t('noPreview', kindName(fileInfo(asset).kind), extLabel(asset)))}</span>
    </div>
  `
}

function relatedAssets(asset, limit = 4) {
  const brands = assetBrandIds(asset)
  return state.allAssets
    .filter((a) => a.id !== asset.id)
    .map((a) => {
      const sharedBrand = Array.from(assetBrandIds(a)).some((id) => brands.has(id))
      const sameCategory = assetCategoryIds(a).some((id) => assetCategoryIds(asset).includes(id))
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
  document.getElementById('ql-position').textContent = index === -1 ? '' : t('position', index + 1, state.filtered.length)

  const title = assetTitle(asset)
  const isFav = state.favorites.has(asset.id)
  const info = fileInfo(asset)
  const materialType = state.materialTypesById.get(asset.material_type_id)
  const langCode = assetLanguage(asset)
  const brandChips = Array.from(assetBrandIds(asset))
    .map((id) => state.brandsById.get(id))
    .filter(Boolean)
    .map((b) => `<button type="button" class="vc-chip vc-chip--link" onclick="closeQuickLook(); setOnlyFilter('brand', ${b.id})" title="${escapeHtml(t('seeAllOf', b.display_name))}">${escapeHtml(b.display_name)}</button>`)
    .join('')
  const related = relatedAssets(asset)
  const size = formatFileSize(asset.file_size)
  // Only formats a browser can show; the rest just download.
  const canOpenOriginal = ['pdf', 'imagen', 'video', 'audio'].includes(info.kind)

  document.getElementById('ql-body').innerHTML = `
    <div class="vc-ql__preview">${quickLookPreview(asset)}</div>
    <div class="vc-ql__content">
      <div>
        <div class="vc-ql__badges">
          <span class="vc-ql__badge" style="background:${info.color};">${icon(info.icon)} ${escapeHtml(extLabel(asset))}</span>
          ${langCode && langCode !== 'MUL' ? `<span class="vc-ql__badge vc-ql__badge--lang">${escapeHtml(languageShort(langCode))}</span>` : ''}
          ${asset.visibility === 'private' ? `<span class="vc-ql__badge vc-ql__badge--private">${icon('icon-key')} ${escapeHtml(t('privateBadge'))}</span>` : ''}
          ${isNewAsset(asset) && !hasNewLabel(asset) ? `<span class="vc-ql__badge vc-ql__badge--new">${icon('icon-sparkles')} ${escapeHtml(t('newBadge'))}</span>` : ''}
          ${labelBadges(asset, 'vc-ql__badge vc-label')}
        </div>
        <h2 class="vc-ql__title" id="ql-title">${escapeHtml(title)}</h2>
        ${asset.description ? `<p class="vc-ql__desc">${escapeHtml(asset.description)}</p>` : ''}
      </div>

      <div class="vc-ql__actions">
        <a class="vc-btn vc-btn--primary" href="${escapeHtml(asset.file_url)}" download onclick="trackDownload(${asset.id})">
          ${icon('icon-download')} ${escapeHtml(t('download'))}${size ? ` · ${size}` : ''}
        </a>
        <button type="button" class="vc-btn vc-btn--ghost" onclick="copyAssetLink(${asset.id})">${icon('icon-link')} ${escapeHtml(t('copyLink'))}</button>
        ${canOpenOriginal ? `<a class="vc-btn vc-btn--ghost" href="${escapeHtml(asset.file_url)}" target="_blank" rel="noopener">${icon('icon-external')} ${escapeHtml(t('open'))}</a>` : ''}
        <button type="button" class="vc-btn vc-btn--ghost vc-btn--icon vc-ql__fav" data-fav-for="${asset.id}" aria-pressed="${isFav}" onclick="toggleFavorite(${asset.id})" title="${escapeHtml(t('favorite'))}" aria-label="${escapeHtml(t('favorite'))}">
          <svg class="vc-icon ${isFav ? 'vc-icon--fill' : ''}" aria-hidden="true"><use href="#icon-heart"></use></svg>
        </button>
      </div>

      <dl class="vc-ql__meta">
        <div><dt>${escapeHtml(t('metaLine'))}</dt><dd>${brandChips || '—'}</dd></div>
        <div><dt>${escapeHtml(t('metaCategory'))}</dt><dd>${assetCategoryIds(asset).map((id) => state.materialTypesById.get(id)).filter(Boolean)
          .map((mt) => `<button type="button" class="vc-chip vc-chip--link" onclick="closeQuickLook(); setOnlyFilter('mt', ${mt.id})" title="${escapeHtml(t('seeCategory'))}"><span style="color:${categoryStyle(mt).color};">${icon(categoryStyle(mt).icon)}</span> ${escapeHtml(mtName(mt))}</button>`).join(' ') || '—'}</dd></div>
        <div><dt>${escapeHtml(t('metaFormat'))}</dt><dd>${escapeHtml(kindName(info.kind))}${info.ext && extLabel(asset) !== kindName(info.kind).toUpperCase() ? ` · ${escapeHtml(extLabel(asset))}` : ''}${size ? ` · ${size}` : ''}</dd></div>
        <div><dt>${escapeHtml(t('metaLanguage'))}</dt><dd>${langCode
          ? `<button type="button" class="vc-chip vc-chip--link" onclick="closeQuickLook(); setOnlyFilter('lang', '${escapeHtml(langCode)}')">${escapeHtml(languageName(langCode))}</button>`
          : '—'}</dd></div>
        <div><dt>${escapeHtml(t('metaPublished'))}</dt><dd>${formatDate(asset.created_at)}</dd></div>
        ${asset.original_filename ? `<div class="vc-ql__meta-wide"><dt>${escapeHtml(t('metaFile'))}</dt><dd class="vc-ql__filename">${escapeHtml(asset.original_filename)}</dd></div>` : ''}
      </dl>

      ${info.kind === 'comprimido' && /zip/i.test(`${info.ext} ${asset.file_type || ''}`) ? `
        <section class="vc-zip" id="ql-zip" data-zip-for="${asset.id}">
          <h3 class="vc-ql__section-title">${icon('icon-archive')} ${escapeHtml(t('zipInside'))}</h3>
          <div class="vc-zip__body"><span class="vc-skeleton vc-zip__skel"></span><span class="vc-skeleton vc-zip__skel"></span><span class="vc-skeleton vc-zip__skel"></span></div>
        </section>` : ''}

      ${related.length ? `
        <section>
          <h3 class="vc-ql__section-title">${escapeHtml(t('related'))}</h3>
          <div class="vc-ql__related">
            ${related.map((r) => {
              const src = previewSourceFor(r)
              const rBrand = state.brandsById.get(r.brand_id)
              return `
                <button type="button" class="vc-related" onclick="openQuickLook(${r.id})">
                  <span class="vc-related__thumb"${src ? '' : ` style="${kindTint(r)}"`}>${src ? `<img src="${escapeHtml(src)}" alt="" loading="lazy" />` : kindPlaceholder(r, '1.4rem')}</span>
                  <span class="vc-related__text">
                    <span class="vc-related__title">${escapeHtml(assetTitle(r))}</span>
                    <span class="vc-related__meta">${escapeHtml(extLabel(r))}${rBrand ? ` · ${escapeHtml(rBrand.display_name)}` : ''}</span>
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
  if (document.getElementById('ql-zip')) loadZipContents(asset.id)
}

// ---- "¿Qué hay dentro?" for ZIP materials ----
const zipCache = new Map()
async function loadZipContents(assetId) {
  const box = () => document.querySelector(`#ql-zip[data-zip-for="${assetId}"] .vc-zip__body`)
  try {
    if (!zipCache.has(assetId)) {
      const res = await fetch(`/api/assets/${assetId}/zip-contents`, { credentials: 'same-origin', headers: api.getHeaders() })
      if (!res.ok) throw new Error(String(res.status))
      zipCache.set(assetId, await res.json())
    }
    const el = box()
    if (el) el.innerHTML = renderZipTree(zipCache.get(assetId))
  } catch {
    const el = box()
    if (el) el.innerHTML = `<p class="vc-zip__note">${escapeHtml(t('zipUnreadable'))}</p>`
  }
}

function renderZipTree(data) {
  const files = (data.entries || []).filter((e) => !e.dir)
  if (!files.length) return `<p class="vc-zip__note">${escapeHtml(t('zipEmpty'))}</p>`
  // Group by folder, keeping the ZIP's own order.
  const groups = new Map()
  files.forEach((f) => {
    const cut = f.name.lastIndexOf('/')
    const folder = cut > 0 ? f.name.slice(0, cut) : ''
    if (!groups.has(folder)) groups.set(folder, [])
    groups.get(folder).push({ ...f, base: f.name.slice(cut + 1) })
  })
  const total = files.reduce((n, f) => n + (f.size || 0), 0)
  const extOf = (name) => (name.match(/\.([a-z0-9]{1,5})$/i) || [])[1]?.toUpperCase() || ''
  return `
    <p class="vc-zip__summary">${escapeHtml(t('zipSummary', files.length, formatFileSize(total)))}${data.truncated ? ` · ${escapeHtml(t('zipTruncated'))}` : ''}</p>
    <div class="vc-zip__tree">
      ${Array.from(groups.entries()).map(([folder, list], i) => `
        <details class="vc-zip__folder" ${i < 3 ? 'open' : ''}>
          <summary>${icon('icon-archive')}<span>${escapeHtml(folder || t('zipRoot'))}</span><small>${list.length}</small></summary>
          <ul>${list.slice(0, 300).map((f) => `<li><span class="vc-zip__ext">${escapeHtml(extOf(f.base) || '·')}</span><span class="vc-zip__name" title="${escapeHtml(f.name)}">${escapeHtml(f.base)}</span><span class="vc-zip__size">${formatFileSize(f.size)}</span></li>`).join('')}
          ${list.length > 300 ? `<li class="vc-zip__more">+${list.length - 300}</li>` : ''}</ul>
        </details>`).join('')}
    </div>`
}

// ============================================
// Command palette (⌘K / Ctrl+K)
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
  if (!palette || palette.hidden) return
  palette.classList.remove('is-open')
  palette.hidden = true
  if (lastFocusBeforeOverlay && document.contains(lastFocusBeforeOverlay)) lastFocusBeforeOverlay.focus({ preventScroll: true })
}

function buildPaletteItems(rawQuery) {
  const query = normalizeText(rawQuery)
  const items = []

  if (!query) {
    const newCount = state.allAssets.filter(isNewAsset).length
    if (newCount) items.push({ group: t('paletteQuick'), icon: 'icon-sparkles', label: t('paletteNews', NEW_WINDOW_DAYS), hint: t('nMaterials', newCount), run: () => toggleNewOnly(true) })
    const favCount = favoriteCount()
    if (favCount) items.push({ group: t('paletteQuick'), icon: 'icon-heart', label: t('favorites'), hint: t('nSaved', favCount), run: () => toggleFavoritesOnly(true) })
    const dlCount = downloadedIds().size
    if (dlCount) items.push({ group: t('paletteQuick'), icon: 'icon-download', label: t('downloads'), hint: t('nDownloaded', dlCount), run: () => toggleDownloadsOnly(true) })
    ;[...state.allAssets]
      .sort((a, b) => (parseDate(b.created_at) || 0) - (parseDate(a.created_at) || 0))
      .slice(0, 6)
      .forEach((asset) => items.push(assetPaletteItem(asset, t('recentUploads'), [])))
    return items
  }

  const tokens = parseQuery(rawQuery)
  const kindOrder = { brand: 0, mt: 1, ft: 2, lang: 3 }
  filterSuggestions(tokens)
    .slice(0, 5)
    .sort((a, b) => kindOrder[a.kind] - kindOrder[b.kind] || b.score - a.score)
    .forEach((f) => items.push({
      group: t(`paletteGroup_${f.kind}`), icon: f.icon, iconColor: f.color || undefined, label: f.label, labelHtml: highlightTokens(f.label, tokens),
      hint: t('nMaterials', f.count), run: () => setOnlyFilter(f.kind, f.id),
    }))

  state.allAssets
    .map((asset) => ({ asset, score: scoreAsset(asset, tokens, query) }))
    .filter((r) => r.score > 0)
    .sort((x, y) => y.score - x.score || (parseDate(y.asset.created_at) || 0) - (parseDate(x.asset.created_at) || 0))
    .slice(0, 8)
    .forEach((r) => items.push(assetPaletteItem(r.asset, t('materials'), tokens)))

  return items
}

function assetPaletteItem(asset, group, tokens) {
  const brand = state.brandsById.get(asset.brand_id)
  const title = assetTitle(asset)
  return {
    group,
    thumb: previewSourceFor(asset),
    icon: fileInfo(asset).icon,
    iconColor: fileInfo(asset).color,
    label: title,
    labelHtml: highlightTokens(title, tokens),
    hint: [extLabel(asset), brand && brand.display_name, formatFileSize(asset.file_size)].filter(Boolean).join(' · '),
    action: t('quickLook'),
    run: () => openQuickLook(asset.id),
  }
}

function renderPaletteResults() {
  const rawQuery = document.getElementById('palette-input').value.trim()
  paletteItems = buildPaletteItems(rawQuery)
  paletteIndex = 0
  const results = document.getElementById('palette-results')

  if (!paletteItems.length) {
    const suggestion = correctedQuery(parseQuery(rawQuery))
    const button = suggestion
      ? `<button type="button" class="vc-didyoumean" onclick="document.getElementById('palette-input').value = ${escapeHtml(JSON.stringify(suggestion))}; renderPaletteResults(); document.getElementById('palette-input').focus()">${escapeHtml(suggestion)}</button>`
      : ''
    results.innerHTML = `
      <div class="vc-palette__empty">
        ${escapeHtml(t('nothingMatches', rawQuery))}
        ${suggestion ? t('didYouMean', button) : escapeHtml(t('tryHint'))}
      </div>`
    return
  }

  let lastGroup = null
  results.innerHTML = paletteItems.map((item, i) => {
    const header = item.group !== lastGroup ? `<div class="vc-palette__group">${escapeHtml(item.group)}</div>` : ''
    lastGroup = item.group
    return `${header}
      <button type="button" class="vc-palette__item" id="palette-item-${i}" role="option" aria-selected="${i === 0}"
              onmousemove="setPaletteIndex(${i})" onclick="runPaletteItem(${i})">
        <span class="vc-palette__item-icon"${item.iconColor ? ` style="color:${item.iconColor};"` : ''}>${item.thumb ? `<img src="${escapeHtml(item.thumb)}" alt="" loading="lazy" />` : icon(item.icon)}</span>
        <span class="vc-palette__item-text">
          <span class="vc-palette__item-label">${item.labelHtml || escapeHtml(item.label)}</span>
          ${item.hint ? `<span class="vc-palette__item-hint">${escapeHtml(item.hint)}</span>` : ''}
        </span>
        <span class="vc-palette__item-action">${escapeHtml(item.action || t('apply'))} ↵</span>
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

  const helpEl = document.getElementById('help')
  if (helpEl && !helpEl.hidden) {
    if (event.key === 'Escape') {
      event.preventDefault()
      closeHelp()
    } else if (event.key === 'Tab') {
      trapFocus(event, helpEl.querySelector('.vc-drawer__panel'))
    }
    return
  }
  if (event.key === '?' && !isTypingTarget(event.target)) {
    event.preventDefault()
    openHelp()
    return
  }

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

  if (event.key === 'Escape') closeAccountMenu()

  // "/" jumps to the main search box.
  if (event.key === '/' && !isTypingTarget(event.target)) {
    event.preventDefault()
    const input = document.getElementById('search-input')
    input.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'center' })
    input.focus({ preventScroll: true })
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
  showToast(t(ok ? 'viewLinkCopied' : 'copyFailedAddress'))
}

async function copyAssetLink(assetId) {
  const url = `${window.location.origin}${window.location.pathname}?asset=${assetId}`
  const ok = await copyText(url)
  showToast(t(ok ? 'assetLinkCopied' : 'assetLinkFailed'))
}

let toastTimer = null

// ---- Default material languages (set per user in the admin panel) ----
// Applied when the link doesn't choose languages and the viewer hasn't
// changed them in this session; "Sin idioma" materials always come along.
function rememberLanguageChoice() {
  try {
    window.sessionStorage.setItem('v2_lang_choice', '1')
  } catch {
    /* private mode */
  }
}
function applyDefaultLanguages() {
  if (state.selectedLanguages.size || !state.materialLanguages.length) return
  let chosen = null
  try {
    chosen = window.sessionStorage.getItem('v2_lang_choice')
  } catch {
    chosen = null
  }
  if (chosen) return
  const present = new Set(state.languageFacets.map((f) => f.id))
  const wanted = [...state.materialLanguages, 'MUL'].filter((code) => present.has(code))
  // Nothing to narrow down if the user's languages already cover everything.
  if (!wanted.length || wanted.length >= present.size) return
  wanted.forEach((code) => state.selectedLanguages.add(code))
}

// ---- "Ver como usuario" banner ----
function renderViewAsBanner() {
  document.getElementById('viewas-banner')?.remove()
  if (!state.viewAs) return
  document.body.classList.add('vc-viewing-as')
  document.body.insertAdjacentHTML('afterbegin', `
    <div class="vc-viewas" id="viewas-banner" role="status">
      ${icon('icon-eye')}
      <span>${t('viewAsBanner', escapeHtml(state.viewAs.user.name || state.viewAs.user.email), escapeHtml(state.viewAs.by.name))}</span>
      <button type="button" class="vc-btn vc-btn--sm" onclick="stopViewAs()">${escapeHtml(t('viewAsExit'))}</button>
    </div>
  `)
}

async function stopViewAs() {
  try {
    await axios.post('/api/auth/view-as/stop')
  } catch {
    /* the cookie expires within the hour anyway */
  }
  window.close()
  setTimeout(() => window.location.replace('/admin'), 150)
}


// ============================================
// Account state, kits, multi-select and ZIP downloads (v2)
// ============================================

// Favorites, previous visit and digest preference from the account. Runs
// after the grid is on screen. Favorites kept in this browser before v2 are
// merged into the account once.
async function syncAccountState() {
  let me
  try {
    me = await api.getMyState()
  } catch {
    return
  }
  state.isStaff = !!me.isStaff
  state.digestOptIn = me.digestOptIn !== false
  if (me.impersonatedBy) {
    // Viewing as someone: show their favourites, write nothing.
    state.favorites = new Set((me.favorites || []).map(Number))
    state.previousVisit = me.lastSeenAt || null
    renderHeaderBar()
    applyFilters()
    return
  }
  const server = new Set((me.favorites || []).map(Number))
  const localOnly = Array.from(state.favorites).filter((id) => !server.has(id))
  if (localOnly.length) api.importFavorites(localOnly).catch(() => {})
  state.favorites = new Set([...server, ...state.favorites])
  storageSet('v2_favorites', JSON.stringify(Array.from(state.favorites)))

  // "Previous visit" stays fixed for this browser session, so reloading
  // doesn't empty "Nuevo desde tu última visita"; the server is told about
  // this visit once per session.
  const KEY = 'v2_prev_visit'
  let stored = null
  try {
    stored = window.sessionStorage.getItem(KEY)
  } catch {
    stored = null
  }
  if (stored === null) {
    state.previousVisit = me.lastSeenAt || null
    try {
      window.sessionStorage.setItem(KEY, state.previousVisit || '')
    } catch {
      /* private mode: fine */
    }
    api.markSeen().catch(() => {})
  } else {
    state.previousVisit = stored || null
  }

  renderHeaderBar()
  if (state.favoritesOnly) applyFilters()
  else {
    document.querySelectorAll('[data-fav-for]').forEach((btn) => {
      const on = state.favorites.has(Number(btn.dataset.favFor))
      btn.setAttribute('aria-pressed', String(on))
      btn.querySelector('svg')?.classList.toggle('vc-icon--fill', on)
    })
    renderSelectionBar()
  }
}

function sinceLastVisit() {
  const since = parseDate(state.previousVisit)
  if (!since) return []
  return state.allAssets
    .filter((a) => (parseDate(a.created_at) || 0) > since)
    .sort((a, b) => (parseDate(b.created_at) || 0) - (parseDate(a.created_at) || 0))
}

async function toggleDigest() {
  const next = !state.digestOptIn
  state.digestOptIn = next
  closeAccountMenu()
  renderHeaderBar()
  try {
    await api.setDigest(next)
    showToast(t('digestSaved', next))
  } catch {
    state.digestOptIn = !next
    renderHeaderBar()
  }
}

// ---- Kits ----
function currentKit() {
  return state.kitSlug ? state.kits.find((k) => k.slug === state.kitSlug) || null : null
}
function kitTitle(kit) {
  return (state.lang === 'en' && kit.title_en) || kit.title
}
function kitDescription(kit) {
  return (state.lang === 'en' && kit.description_en) || kit.description || ''
}
function kitAssets(kit) {
  return kit.asset_ids.map((id) => state.assetsById.get(id)).filter(Boolean)
}
function totalSize(assets) {
  return assets.reduce((sum, a) => sum + (Number(a.file_size) || 0), 0)
}

function kitCard(kit) {
  const assets = kitAssets(kit)
  const thumbs = assets.map(previewSourceFor).filter(Boolean).slice(0, 4)
  return `
    <button type="button" class="vc-rail-card vc-rail-card--kit" onclick="openKit(${escapeHtml(JSON.stringify(kit.slug))})" title="${escapeHtml(kitTitle(kit))}">
      <span class="vc-rail-card__thumb vc-kit-mosaic vc-kit-mosaic--${Math.max(1, thumbs.length)}">
        ${thumbs.length ? thumbs.map((src) => `<img src="${escapeHtml(src)}" alt="" loading="lazy" />`).join('') : icon('icon-archive')}
        <span class="vc-rail-card__type">${escapeHtml(t('kitLabel'))}</span>
      </span>
      <span class="vc-rail-card__title">${escapeHtml(kitTitle(kit))}</span>
      <span class="vc-rail-card__meta">${escapeHtml(t('kitCount', assets.length))} · ${escapeHtml(formatFileSize(totalSize(assets)))}</span>
    </button>
  `
}

function openKit(slug) {
  state.kitSlug = slug
  applyFilters({ animate: true })
  document.getElementById('kit-banner')?.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'start' })
}

function exitKit() {
  state.kitSlug = null
  applyFilters({ animate: true })
}

function kitLink(kit) {
  return `${window.location.origin}/catalog-v2?kit=${encodeURIComponent(kit.slug)}`
}

async function copyKitLink() {
  const kit = currentKit()
  if (!kit) return
  try {
    await navigator.clipboard.writeText(kitLink(kit))
    showToast(t('kitLinkCopied'))
  } catch {
    showToast(t('copyFailedAddress'))
  }
}

function renderKitBanner() {
  const el = document.getElementById('kit-banner')
  if (!el) return
  const kit = currentKit()
  if (!kit) {
    el.hidden = true
    el.innerHTML = ''
    return
  }
  const assets = kitAssets(kit)
  const description = kitDescription(kit)
  el.hidden = false
  el.innerHTML = `
    <div class="vc-kit-banner__text">
      <span class="vc-kit-banner__eyebrow">${icon('icon-archive')} ${escapeHtml(t('kitLabel'))} · ${escapeHtml(t('kitCount', assets.length))}</span>
      <h2 class="vc-kit-banner__title">${escapeHtml(kitTitle(kit))}</h2>
      ${description ? `<p class="vc-kit-banner__desc">${escapeHtml(description)}</p>` : ''}
    </div>
    <div class="vc-kit-banner__actions">
      <button type="button" class="vc-btn vc-btn--primary" onclick="downloadZip(currentKit().asset_ids, currentKit().slug)" ${state.zipBusy ? 'disabled' : ''}>
        ${icon('icon-download')} ${escapeHtml(state.zipBusy ? state.zipStatus : t('kitDownload', formatFileSize(totalSize(assets))))}
      </button>
      <button type="button" class="vc-btn vc-btn--ghost" onclick="copyKitLink()">${icon('icon-link')} ${escapeHtml(t('kitCopyLink'))}</button>
      <button type="button" class="vc-btn vc-btn--ghost" onclick="exitKit()">${icon('icon-close')} ${escapeHtml(t('kitExit'))}</button>
    </div>
  `
}

// ---- Multi-select ----
function onCardPreview(assetId) {
  if (state.selectMode) toggleSelected(assetId)
  else openQuickLook(assetId)
}

function toggleSelectMode(force) {
  state.selectMode = typeof force === 'boolean' ? force : !state.selectMode
  if (!state.selectMode) state.selected.clear()
  document.getElementById('select-toggle')?.setAttribute('aria-pressed', String(state.selectMode))
  document.body.classList.toggle('vc-selecting', state.selectMode)
  renderGrid()
  renderSelectionBar()
}

function toggleSelected(assetId) {
  const id = Number(assetId)
  if (state.selected.has(id)) state.selected.delete(id)
  else state.selected.add(id)
  const on = state.selected.has(id)
  document.querySelector(`[data-card-for="${id}"]`)?.classList.toggle('is-selected', on)
  document.querySelector(`[data-select-for="${id}"]`)?.setAttribute('aria-pressed', String(on))
  renderSelectionBar()
}

function selectAllFiltered() {
  state.filtered.forEach((a) => state.selected.add(a.id))
  renderGrid()
  renderSelectionBar()
}

function clearSelection() {
  state.selected.clear()
  renderGrid()
  renderSelectionBar()
}

function renderSelectionBar() {
  const bar = document.getElementById('selection-bar')
  if (!bar) return
  if (!state.selectMode) {
    bar.hidden = true
    bar.innerHTML = ''
    return
  }
  const assets = Array.from(state.selected).map((id) => state.assetsById.get(id)).filter(Boolean)
  const remaining = state.filtered.filter((a) => !state.selected.has(a.id)).length
  bar.hidden = false
  bar.setAttribute('aria-label', t('selectionBar'))
  bar.innerHTML = `
    <span class="vc-selbar__count" aria-live="polite">${escapeHtml(state.zipBusy ? state.zipStatus : t('selectedN', assets.length, assets.length ? formatFileSize(totalSize(assets)) : ''))}</span>
    <div class="vc-selbar__actions">
      ${remaining && !state.zipBusy ? `<button type="button" class="vc-btn vc-btn--ghost vc-btn--sm" onclick="selectAllFiltered()">${escapeHtml(t('selectAllVisible', state.filtered.length))}</button>` : ''}
      ${assets.length && !state.zipBusy ? `<button type="button" class="vc-btn vc-btn--ghost vc-btn--sm" onclick="clearSelection()">${escapeHtml(t('clearSelection'))}</button>` : ''}
      ${state.isStaff && assets.length && !state.zipBusy ? `<button type="button" class="vc-btn vc-btn--ghost vc-btn--sm" onclick="saveSelectionAsKit()">${icon('icon-archive')} ${escapeHtml(t('saveAsKit'))}</button>` : ''}
      <button type="button" class="vc-btn vc-btn--primary vc-btn--sm" onclick="downloadZip(Array.from(state.selected))" ${assets.length && !state.zipBusy ? '' : 'disabled'}>${icon('icon-download')} ${escapeHtml(t('downloadZip'))}</button>
      <button type="button" class="vc-icon-btn" onclick="toggleSelectMode(false)" aria-label="${escapeHtml(t('exitSelect'))}" title="${escapeHtml(t('exitSelect'))}">${icon('icon-close')}</button>
    </div>
  `
}

async function saveSelectionAsKit() {
  const ids = Array.from(state.selected)
  if (!ids.length) return
  const name = window.prompt(t('kitNamePrompt'))
  if (!name || !name.trim()) return
  try {
    const created = await api.createKit({ title: name.trim(), asset_ids: ids })
    state.kits = await api.getKits().catch(() => state.kits)
    const kit = state.kits.find((k) => k.slug === created.slug)
    if (kit) navigator.clipboard?.writeText(kitLink(kit)).catch(() => {})
    toggleSelectMode(false)
    showToast(t('kitSaved'))
    if (kit) openKit(kit.slug)
  } catch {
    showToast(t('kitSaveFailed'))
  }
}

// ---- ZIP download (built in the browser from /api/files) ----
const ZIP_MAX_BYTES = 1.5 * 1024 ** 3
const JSZIP_SRC = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'

function loadScriptOnce(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`) && window.JSZip) return resolve()
    const el = document.createElement('script')
    el.src = src
    el.onload = resolve
    el.onerror = () => reject(new Error('script'))
    document.head.appendChild(el)
  })
}

function zipEntryName(asset, used) {
  const ext = (fileInfo(asset).ext || '').toLowerCase()
  let name = String(asset.original_filename || assetTitle(asset) || `material-${asset.id}`).replace(/[\\/:*?"<>|]+/g, '-').trim()
  if (ext && !name.toLowerCase().endsWith(`.${ext}`)) name += `.${ext}`
  let candidate = name
  for (let n = 2; used.has(candidate.toLowerCase()); n++) candidate = name.replace(/(\.[^.]+)?$/, ` (${n})$1`)
  used.add(candidate.toLowerCase())
  return candidate
}

function setZipStatus(text) {
  state.zipStatus = text
  renderSelectionBar()
  renderKitBanner()
}

async function downloadZip(ids, name) {
  if (state.zipBusy) return
  const assets = ids.map((id) => state.assetsById.get(Number(id))).filter(Boolean)
  if (!assets.length) return
  if (totalSize(assets) > ZIP_MAX_BYTES) {
    showToast(t('zipTooBig', formatFileSize(ZIP_MAX_BYTES)))
    return
  }
  state.zipBusy = true
  setZipStatus(t('zipPreparing', 0, assets.length))
  let failed = 0
  try {
    await loadScriptOnce(JSZIP_SRC)
    const zip = new window.JSZip()
    const used = new Set()
    for (let i = 0; i < assets.length; i++) {
      const asset = assets[i]
      setZipStatus(t('zipPreparing', i + 1, assets.length))
      try {
        const response = await fetch(asset.file_url, { credentials: 'same-origin', headers: api.getHeaders() })
        if (!response.ok) throw new Error(String(response.status))
        zip.file(zipEntryName(asset, used), await response.blob(), { binary: true })
        trackDownload(asset.id)
      } catch {
        failed++
      }
    }
    if (failed === assets.length) throw new Error('nothing downloaded')
    setZipStatus(t('zipCompressing'))
    // Media is already compressed: STORE keeps it fast and light on memory.
    const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE', streamFiles: true })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `${name || 'pbserum-brand-center'}-${new Date().toISOString().slice(0, 10)}.zip`
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(link.href), 60000)
    showToast(failed ? t('zipFailed', failed) : t('zipReady'))
  } catch {
    showToast(t('zipError'))
  } finally {
    state.zipBusy = false
    state.zipStatus = ''
    renderSelectionBar()
    renderKitBanner()
  }
}

// ---- Ayuda (user guide) ----
const HELP_VIDEOS = [
  { lang: 'es', title: 'Vídeo guía (español)', src: 'https://brandcenter.pbserum.com/api/files/Brand%20Center%20%20ESP.mp4', size: '26,8 MB' },
  { lang: 'en', title: 'Video guide (English)', src: 'https://brandcenter.pbserum.com/api/files/Brand%20Center%20%20ENG.mp4', size: '26,8 MB' },
]
const HELP = {
  es: {
    title: 'Ayuda y guía de uso',
    intro: 'Todo lo que necesitas para encontrar y descargar los materiales de PBSerum.',
    sections: [
      ['icon-search', 'Buscar un material', [
        'Escribe en el buscador lo que necesitas: nombre del producto, tipo de material («folleto», «vídeo», «roll up»…) o idioma.',
        'No hace falta escribirlo perfecto: encuentra resultados aunque haya faltas y entiende español e inglés.',
        'Si no hay resultados, te proponemos «¿Quizás querías decir…?» y materiales parecidos.',
        'Atajo: pulsa <kbd>/</kbd> para ir al buscador, o <kbd>Ctrl</kbd> <kbd>K</kbd> (<kbd>⌘</kbd> <kbd>K</kbd> en Mac) para la búsqueda rápida.',
      ]],
      ['icon-layers', 'Filtrar', [
        'En el panel de la izquierda filtra por línea de producto, categoría, tipo de archivo e idioma.',
        'Los filtros activos aparecen como etiquetas encima de los resultados; pulsa la × para quitar uno.',
        '«Compartir vista» copia un enlace con tu búsqueda y filtros para enviárselo a alguien.',
      ]],
      ['icon-eye', 'Ver un material', [
        'Pulsa la imagen de cualquier material para abrir la vista rápida: imagen grande, formato, idioma, tamaño y materiales relacionados.',
        'Con las flechas ← → del teclado pasas al anterior o al siguiente.',
      ]],
      ['icon-download', 'Descargar', [
        'Cada material tiene su botón de descarga.',
        'Para descargar varios a la vez, pulsa «Seleccionar», marca los que quieras y «Descargar ZIP».',
        'En «Mis descargas» tienes todo lo que has descargado, lo más reciente primero.',
      ]],
      ['icon-heart', 'Favoritos y novedades', [
        'Pulsa el corazón de un material para guardarlo en «Mis favoritos». Se guardan en tu cuenta, así que los verás también desde el móvil.',
        'Los materiales nuevos llevan la etiqueta «Nuevo». En «Accesos rápidos» → «Novedades» ves lo publicado desde tu última visita.',
      ]],
      ['icon-globe', 'Idioma', [
        'Cambia el idioma de la web con los botones ES / EN de arriba.',
        'Por defecto ves los materiales en tu idioma y los que valen para todos los idiomas; puedes cambiarlo en el filtro «Idioma».',
      ]],
    ],
    videos: 'Vídeos tutoriales',
    videosNote: 'Los vídeos muestran la versión anterior del Brand Center; las funciones básicas son las mismas.',
    download: 'Descargar vídeo',
    contactTitle: '¿No encuentras algo?',
    contact: 'Escribe a tu area manager o a tu contacto de PBSerum y te ayudamos. Si un material debería estar y no lo ves, puede que no esté disponible para tu país o tu línea de producto.',
    shortcuts: 'Pulsa <kbd>?</kbd> en cualquier momento para abrir esta ayuda.',
  },
  en: {
    title: 'Help and user guide',
    intro: 'Everything you need to find and download PBSerum materials.',
    sections: [
      ['icon-search', 'Search for a material', [
        'Type what you need in the search box: product name, type of material ("leaflet", "video", "roll up"…) or language.',
        'It does not need to be perfect: it finds results despite typos and understands English and Spanish.',
        'If nothing matches, we suggest "Did you mean…?" and similar materials.',
        'Shortcut: press <kbd>/</kbd> to jump to the search box, or <kbd>Ctrl</kbd> <kbd>K</kbd> (<kbd>⌘</kbd> <kbd>K</kbd> on Mac) for quick search.',
      ]],
      ['icon-layers', 'Filter', [
        'Use the left panel to filter by product line, category, file type and language.',
        'Active filters show as chips above the results; press × to remove one.',
        '"Share view" copies a link with your search and filters so you can send it to someone.',
      ]],
      ['icon-eye', 'Preview a material', [
        'Click the image of any material to open the quick look: large preview, format, language, size and related materials.',
        'Use the ← → keys to go to the previous or next one.',
      ]],
      ['icon-download', 'Download', [
        'Every material has its own download button.',
        'To download several at once, press "Select", tick the ones you want and "Download ZIP".',
        '"My downloads" lists everything you have downloaded, most recent first.',
      ]],
      ['icon-heart', 'Favourites and new materials', [
        'Press the heart on a material to save it to "My favourites". They are stored in your account, so you also see them on your phone.',
        'New materials carry a "New" label. In "Quick access" → "What\'s new" you see what has been published since your last visit.',
      ]],
      ['icon-globe', 'Language', [
        'Switch the site language with the ES / EN buttons at the top.',
        'By default you see materials in your language plus those valid for every language; change it in the "Language" filter.',
      ]],
    ],
    videos: 'Video tutorials',
    videosNote: 'The videos show the previous version of the Brand Center; the basics work the same way.',
    download: 'Download video',
    contactTitle: "Can't find something?",
    contact: 'Write to your area manager or your PBSerum contact and we will help. If a material should be there and you do not see it, it may not be available for your country or product line.',
    shortcuts: 'Press <kbd>?</kbd> at any time to open this help.',
  },
}
let helpReturnFocus = null

function renderHelp() {
  const h = HELP[state.lang] || HELP.es
  document.getElementById('help-title').textContent = h.title
  const videos = HELP_VIDEOS.slice().sort((a, b) => (a.lang === state.lang ? -1 : b.lang === state.lang ? 1 : 0))
  document.getElementById('help-body').innerHTML = `
    <p class="vc-help__intro">${escapeHtml(h.intro)}</p>
    <div class="vc-help__sections">
      ${h.sections.map(([iconId, title, items], i) => `
        <details class="vc-help__item" ${i === 0 ? 'open' : ''}>
          <summary>${icon(iconId)}<span>${escapeHtml(title)}</span>${icon('icon-chevron-down', 'vc-help__chev')}</summary>
          <ul>${items.map((line) => `<li>${line}</li>`).join('')}</ul>
        </details>`).join('')}
    </div>
    <h3 class="vc-help__subtitle">${icon('icon-play')} ${escapeHtml(h.videos)}</h3>
    <p class="vc-help__note">${escapeHtml(h.videosNote)}</p>
    <div class="vc-help__videos">
      ${videos.map((v) => `
        <figure class="vc-help__video">
          <video controls preload="none" playsinline src="${v.src}"></video>
          <figcaption><span>${escapeHtml(v.title)}</span><a href="${v.src}" download target="_blank" rel="noopener">${icon('icon-download')} ${escapeHtml(h.download)} · ${v.size}</a></figcaption>
        </figure>`).join('')}
    </div>
    <div class="vc-help__contact">
      <h3 class="vc-help__subtitle">${escapeHtml(h.contactTitle)}</h3>
      <p>${escapeHtml(h.contact)}</p>
    </div>
    <p class="vc-help__note">${h.shortcuts}</p>
  `
}

function openHelp() {
  const el = document.getElementById('help')
  if (!el) return
  helpReturnFocus = document.activeElement
  renderHelp()
  el.hidden = false
  document.body.classList.add('vc-no-scroll')
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('is-open')))
  el.querySelector('.vc-icon-btn')?.focus({ preventScroll: true })
}

function closeHelp() {
  const el = document.getElementById('help')
  if (!el || el.hidden) return
  el.querySelectorAll('video').forEach((v) => v.pause())
  el.classList.remove('is-open')
  setTimeout(() => {
    if (!el.classList.contains('is-open')) el.hidden = true
  }, prefersReducedMotion ? 0 : 250)
  document.body.classList.remove('vc-no-scroll')
  helpReturnFocus?.focus?.()
}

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
