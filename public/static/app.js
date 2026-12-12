// ============================================
// BRAND CENTER - Frontend Application
// ============================================

// Global state
const state = {
  currentUser: null,
  currentPage: 'login',
  brands: [],
  materialTypes: [],
  assets: [],
  users: [],
  labels: [],
  selectedBrand: null,
  selectedSubBrand: null,
  selectedMaterialType: null,
  loading: false,
  // Assets Library search bar
  assetSearch: '',           // name/ID search term
  assetFileTypeFilter: '',   // selected file type (e.g. 'pdf', 'jpg')
  availableFileTypes: [],    // [{ file_type, count }]
  // Bulk edit state
  selectedAssets: [],  // Array of selected asset IDs
  bulkEditMode: false,  // Toggle bulk edit mode
  // Password reset state
  showForgotPasswordModal: false,
  showResetPasswordForm: false,
  resetToken: null,
  // Analytics state
  analyticsData: {
    stats: null,
    topAssets: [],
    usersHistory: [], // Complete history for all users
    brandActivity: [],
    timeline: [],
    allAssets: [],
    selectedPeriod: 30,
    activeTab: 'overview', // 'overview', 'user-details', or 'user-history'
    selectedUserId: null,
    userDetailHistory: []
  },
  expandedUserId: null, // Track which user's history is expanded
  // Reports / Informes state
  reportsData: {
    loading: false,
    data: null,           // { kpis, byBrand, byRegion, byCountry, timeline, byAsset }
    filters: {            // available filter options
      regions: [],
      countries: [],
      brands: []
    },
    selected: {           // currently applied filters
      days: '30',
      region: '',
      country: '',
      brand_id: ''
    },
    // Per-asset download detail modal (who downloaded it, email, IP, when)
    assetDownloads: {
      open: false,
      loading: false,
      assetId: null,
      assetTitle: '',
      events: []
    }
  }
}

// Chart.js instances (kept so we can destroy before re-rendering)
const reportCharts = {}

// Canonical list of world countries (Spanish), used for the country autocomplete
const WORLD_COUNTRIES = ["Afganistán","Albania","Alemania","Andorra","Angola","Antigua y Barbuda","Arabia Saudita","Argelia","Argentina","Armenia","Australia","Austria","Azerbaiyán","Bahamas","Bangladés","Barbados","Baréin","Bélgica","Belice","Benín","Bielorrusia","Birmania","Bolivia","Bosnia y Herzegovina","Botsuana","Brasil","Brunéi","Bulgaria","Burkina Faso","Burundi","Bután","Cabo Verde","Camboya","Camerún","Canadá","Catar","Chad","Chile","China","Chipre","Ciudad del Vaticano","Colombia","Comoras","Congo","Corea del Norte","Corea del Sur","Costa de Marfil","Costa Rica","Croacia","Cuba","Dinamarca","Dominica","Ecuador","Egipto","El Salvador","Emiratos Árabes Unidos","Eritrea","Eslovaquia","Eslovenia","España","Estados Unidos","Estonia","Esuatini","Etiopía","Filipinas","Finlandia","Fiyi","Francia","Gabón","Gambia","Georgia","Ghana","Granada","Grecia","Guatemala","Guinea","Guinea Ecuatorial","Guinea-Bisáu","Guyana","Haití","Honduras","Hungría","India","Indonesia","Irak","Irán","Irlanda","Islandia","Islas Marshall","Islas Salomón","Israel","Italia","Jamaica","Japón","Jordania","Kazajistán","Kenia","Kirguistán","Kiribati","Kosovo","Kuwait","Laos","Lesoto","Letonia","Líbano","Liberia","Libia","Liechtenstein","Lituania","Luxemburgo","Macedonia del Norte","Madagascar","Malasia","Malaui","Maldivas","Malí","Malta","Marruecos","Mauricio","Mauritania","México","Micronesia","Moldavia","Mónaco","Mongolia","Montenegro","Mozambique","Namibia","Nauru","Nepal","Nicaragua","Níger","Nigeria","Noruega","Nueva Zelanda","Omán","Países Bajos","Pakistán","Palaos","Palestina","Panamá","Papúa Nueva Guinea","Paraguay","Perú","Polonia","Portugal","Reino Unido","República Centroafricana","República Checa","República Dominicana","Ruanda","Rumanía","Rusia","Samoa","San Cristóbal y Nieves","San Marino","San Vicente y las Granadinas","Santa Lucía","Santo Tomé y Príncipe","Senegal","Serbia","Seychelles","Sierra Leona","Singapur","Siria","Somalia","Sri Lanka","Sudáfrica","Sudán","Sudán del Sur","Suecia","Suiza","Surinam","Tailandia","Taiwán","Tanzania","Tayikistán","Timor Oriental","Togo","Tonga","Trinidad y Tobago","Túnez","Turkmenistán","Turquía","Tuvalu","Ucrania","Uganda","Uruguay","Uzbekistán","Vanuatu","Venezuela","Vietnam","Yemen","Yibuti","Zambia","Zimbabue"]

// Shared <datalist> so any country <input list="countries-datalist"> autocompletes
const renderCountriesDatalist = () => `
  <datalist id="countries-datalist">
    ${WORLD_COUNTRIES.map(cn => `<option value="${cn}"></option>`).join('')}
  </datalist>
`

// ============================================
// Utility Functions
// ============================================

const $ = (selector) => document.querySelector(selector)
const $$ = (selector) => document.querySelectorAll(selector)

const showLoading = () => {
  state.loading = true
  render()
}

const hideLoading = () => {
  state.loading = false
  render()
}

// Toast at the bottom centre (same style as the catalogue), announced to
// screen readers. Errors stay a little longer.
const showNotification = (message, type = 'success') => {
  let host = document.getElementById('ux-toasts')
  if (!host) {
    host = document.createElement('div')
    host.id = 'ux-toasts'
    host.className = 'ux-toasts'
    host.setAttribute('role', 'status')
    host.setAttribute('aria-live', 'polite')
    document.body.appendChild(host)
  }
  const toast = document.createElement('div')
  toast.className = `ux-toast ux-toast--${type === 'error' ? 'error' : 'ok'}`
  toast.innerHTML = `<i class="fas ${type === 'error' ? 'fa-circle-exclamation' : 'fa-circle-check'}" aria-hidden="true"></i><span></span>`
  toast.querySelector('span').textContent = String(message).replace(/^[✅❌⚠️\s]+/u, '')
  host.appendChild(toast)
  setTimeout(() => toast.classList.add('is-leaving'), type === 'error' ? 5200 : 2800)
  setTimeout(() => toast.remove(), type === 'error' ? 5600 : 3200)
}

// A toast with "Deshacer": the action is already shown as done; onUndo puts
// it back. Used instead of "¿Seguro?" for actions that can be reverted.
const showUndoToast = (message, onUndo, ms = 8000) => {
  let host = document.getElementById('ux-toasts')
  if (!host) {
    host = document.createElement('div')
    host.id = 'ux-toasts'
    host.className = 'ux-toasts'
    host.setAttribute('role', 'status')
    host.setAttribute('aria-live', 'polite')
    document.body.appendChild(host)
  }
  const toast = document.createElement('div')
  toast.className = 'ux-toast ux-toast--ok ux-toast--undo'
  toast.innerHTML = '<i class="fas fa-circle-check" aria-hidden="true"></i><span></span><button type="button" class="ux-toast__undo">Deshacer</button><i class="ux-toast__timer" aria-hidden="true"></i>'
  toast.querySelector('span').textContent = message
  toast.style.setProperty('--undo-ms', `${ms}ms`)
  let done = false
  const finish = () => {
    if (done) return
    done = true
    toast.classList.add('is-leaving')
    setTimeout(() => toast.remove(), 400)
  }
  toast.querySelector('button').addEventListener('click', async () => {
    if (done) return
    finish()
    try {
      await onUndo()
    } catch (err) {
      console.error('Undo error:', err)
      showNotification('No se pudo deshacer', 'error')
    }
  })
  host.appendChild(toast)
  toast.querySelector('button').focus({ preventScroll: true })
  setTimeout(finish, ms)
  return finish
}

const formatDate = (dateString) => {
  if (!dateString) return 'N/A'
  const date = new Date(dateString)
  return date.toLocaleDateString('en-US', { 
    year: 'numeric', 
    month: 'short', 
    day: 'numeric' 
  })
}

const formatFileSize = (bytes) => {
  if (!bytes) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i]
}

const getFileIcon = (fileType) => {
  if (!fileType) return 'fa-file'
  
  if (fileType.includes('pdf')) return 'fa-file-pdf'
  if (fileType.includes('word') || fileType.includes('doc')) return 'fa-file-word'
  if (fileType.includes('excel') || fileType.includes('sheet')) return 'fa-file-excel'
  if (fileType.includes('powerpoint') || fileType.includes('presentation')) return 'fa-file-powerpoint'
  if (fileType.includes('image') || fileType.includes('jpg') || fileType.includes('png')) return 'fa-file-image'
  if (fileType.includes('video')) return 'fa-file-video'
  if (fileType.includes('zip') || fileType.includes('rar')) return 'fa-file-zipper'
  
  return 'fa-file'
}

const getFileIconColor = (fileType) => {
  if (!fileType) return ''
  
  if (fileType.includes('pdf')) return 'pdf-icon'
  if (fileType.includes('word') || fileType.includes('doc')) return 'word-icon'
  if (fileType.includes('excel') || fileType.includes('sheet')) return 'excel-icon'
  if (fileType.includes('powerpoint') || fileType.includes('presentation')) return 'ppt-icon'
  if (fileType.includes('image')) return 'image-icon'
  if (fileType.includes('video')) return 'video-icon'
  if (fileType.includes('zip') || fileType.includes('rar')) return 'zip-icon'
  
  return ''
}

// ============================================
// API Functions
// ============================================

const api = {
  async login(email, password) {
    const response = await axios.post('/api/auth/login', { email, password })
    return response.data
  },
  
  // The session lives in an HttpOnly cookie set by /api/auth/login, so the
  // server always knows who is calling — no user id is sent from here.
  async getSession() {
    const response = await axios.get('/api/auth/session')
    return response.data
  },

  async logout() {
    await axios.post('/api/auth/logout')
  },
  
  async getLabels() {
    const response = await axios.get('/api/labels')
    return response.data.labels || []
  },

  async createLabel(data) {
    const response = await axios.post('/api/labels', data)
    return response.data
  },

  async updateLabel(id, data) {
    const response = await axios.put(`/api/labels/${id}`, data)
    return response.data
  },

  async deleteLabel(id) {
    const response = await axios.delete(`/api/labels/${id}`)
    return response.data
  },

  async getBrands() {
    const response = await axios.get('/api/brands')
    return response.data.brands
  },
  
  async getSubBrands(brandId) {
    const response = await axios.get(`/api/brands/${brandId}/sub-brands`)
    return response.data.subBrands
  },
  
  async getMaterialTypes(lang = 'en') {
    const response = await axios.get(`/api/material-types?lang=${lang}`)
    return response.data.materialTypes
  },
  
  async getAssets(filters = {}) {
    let url = '/api/assets?'
    if (filters.brand_id) url += `brand_id=${filters.brand_id}&`
    if (filters.sub_brand_id) url += `sub_brand_id=${filters.sub_brand_id}&`
    if (filters.material_type_id) url += `material_type_id=${filters.material_type_id}&`
    if (filters.search) url += `search=${encodeURIComponent(filters.search)}&`
    if (filters.file_type) url += `file_type=${encodeURIComponent(filters.file_type)}&`

    
    // Add cache-busting timestamp to force fresh data
    url += `_t=${Date.now()}&`
    
    const response = await axios.get(url, {
      headers: {
        'Cache-Control': 'no-cache',
        'Pragma': 'no-cache'
      }
    })
    return response.data.assets
  },

  async getFileTypes() {
    const response = await axios.get('/api/assets/file-types')
    return response.data.fileTypes
  },

  async createAsset(data) {
    const response = await axios.post('/api/assets', data)
    return response.data
  },
  
  async updateAsset(id, data) {
    const response = await axios.put(`/api/assets/${id}`, data)
    return response.data
  },
  
  async bulkEditAssets(data) {
    const response = await axios.post('/api/assets/bulk-edit', data)
    return response.data
  },
  
  async deleteAsset(id) {
    const response = await axios.delete(`/api/assets/${id}`)
    return response.data
  },
  
  async uploadFile(file, onProgress) {
    const MAX_SIZE_SIMPLE = 80 * 1024 * 1024; // 80 MB
    
    // For small files, use traditional upload
    if (file.size < MAX_SIZE_SIMPLE) {
      const formData = new FormData()
      formData.append('file', file)
      
      const response = await axios.post('/api/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (progressEvent) => {
          if (onProgress && progressEvent.total) {
            const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total)
            onProgress(percentCompleted)
          }
        }
      })
      return response.data
    }
    
    // For large files, use R2 multipart upload
    const CHUNK_SIZE = 50 * 1024 * 1024; // 50 MB chunks
    const totalChunks = Math.ceil(file.size / CHUNK_SIZE)
    
    console.log(`📦 Uploading large file: ${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)`)
    console.log(`📊 Split into ${totalChunks} chunks`)
    
    try {
      // Step 1: Start multipart upload
      const startResponse = await axios.post('/api/upload/start-multipart', {
        filename: file.name,
        contentType: file.type
      })
      
      const { uploadId, filename, key } = startResponse.data
      console.log(`🔑 Multipart upload started: ${uploadId}`)
      
      const uploadedParts = []
      
      // Step 2: Upload each chunk
      for (let partNumber = 1; partNumber <= totalChunks; partNumber++) {
        const start = (partNumber - 1) * CHUNK_SIZE
        const end = Math.min(start + CHUNK_SIZE, file.size)
        const chunk = file.slice(start, end)
        
        const formData = new FormData()
        formData.append('chunk', chunk)
        formData.append('key', key)
        formData.append('uploadId', uploadId)
        formData.append('partNumber', partNumber.toString())
        
        console.log(`⬆️ Uploading chunk ${partNumber}/${totalChunks} (${(chunk.size / 1024 / 1024).toFixed(2)} MB)`)
        
        const response = await axios.post('/api/upload/chunk', formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        })
        
        uploadedParts.push({
          partNumber,
          etag: response.data.etag
        })
        
        // Update progress
        if (onProgress) {
          const percentCompleted = Math.round((partNumber / totalChunks) * 100)
          onProgress(percentCompleted)
        }
      }
      
      // Step 3: Complete multipart upload
      console.log(`✅ All chunks uploaded, completing multipart upload...`)
      const completeResponse = await axios.post('/api/upload/complete-multipart', {
        key,
        uploadId,
        parts: uploadedParts
      })
      
      console.log('✅ Upload complete!')
      return {
        success: true,
        filename: completeResponse.data.filename,
        fileUrl: completeResponse.data.fileUrl,
        fileType: file.type,
        fileSize: file.size
      }
      
    } catch (error) {
      console.error('❌ Upload error:', error)
      
      // Try to abort multipart upload on error
      if (error.response?.data?.uploadId && error.response?.data?.key) {
        try {
          await axios.post('/api/upload/abort-multipart', {
            key: error.response.data.key,
            uploadId: error.response.data.uploadId
          })
          console.log('🗑️ Multipart upload aborted')
        } catch (abortError) {
          console.error('Failed to abort multipart upload:', abortError)
        }
      }
      
      throw error
    }
  },
  
  async getUsers() {
    const response = await axios.get('/api/users')
    return response.data.users
  },
  
  async createUser(data) {
    const response = await axios.post('/api/users', data)
    return response.data
  },
  
  async updateUser(id, data) {
    const response = await axios.put(`/api/users/${id}`, data)
    return response.data
  },
  
  async deactivateUser(id) {
    const response = await axios.patch(`/api/users/${id}/deactivate`)
    return response.data
  },

  async activateUser(id) {
    const response = await axios.patch(`/api/users/${id}/activate`)
    return response.data
  },

  async deleteUser(id) {
    const response = await axios.delete(`/api/users/${id}`)
    return response.data
  },
  
  async updateUserPassword(userId, newPassword) {
    const response = await axios.put(`/api/users/${userId}/password`, { newPassword })
    return response.data
  },

  async generateUserPassword(userId) {
    const response = await axios.post(`/api/users/${userId}/reset-password`)
    return response.data
  },
  
  async syncUsersToMailchimp(offset = 0, limit = 40) {
    const response = await axios.post(`/api/users/sync-mailchimp?offset=${offset}&limit=${limit}`)
    return response.data
  },
  
  async getStats() {
    const response = await axios.get('/api/stats')
    return response.data
  },
  
  // Brands management
  async createBrand(data) {
    const response = await axios.post('/api/brands', data)
    return response.data
  },
  
  async updateBrand(id, data) {
    const response = await axios.put(`/api/brands/${id}`, data)
    return response.data
  },
  
  async deleteBrand(id) {
    const response = await axios.delete(`/api/brands/${id}`)
    return response.data
  },
  
  // Material types management
  async createMaterialType(data) {
    const response = await axios.post('/api/material-types', data)
    return response.data
  },
  
  async updateMaterialType(id, data) {
    const response = await axios.put(`/api/material-types/${id}`, data)
    return response.data
  },
  
  async deleteMaterialType(id) {
    const response = await axios.delete(`/api/material-types/${id}`)
    return response.data
  },
  
  // Analytics
  async getAnalyticsStats(days = 30) {
    const response = await axios.get(`/api/analytics/stats?days=${days}`)
    return response.data
  },
  
  async getTopAssets(days = 30, limit = 10) {
    const response = await axios.get(`/api/analytics/top-assets?days=${days}&limit=${limit}`)
    return response.data
  },
  
  async getUserActivity(days = 30) {
    const response = await axios.get(`/api/analytics/by-user?days=${days}`)
    return response.data
  },
  
  async getBrandActivity(days = 30) {
    const response = await axios.get(`/api/analytics/by-brand?days=${days}`)
    return response.data
  },
  
  async getTimeline(days = 30) {
    const response = await axios.get(`/api/analytics/timeline?days=${days}`)
    return response.data
  },
  
  async getAllAssetsAnalytics(days = 30) {
    const response = await axios.get(`/api/analytics/all-assets?days=${days}`)
    return response.data
  },
  
  async getUsersHistory(days = 30) {
    const response = await axios.get(`/api/analytics/users-history?days=${days}`)
    return response.data
  },

  // Reports / Informes
  async getReportFilters() {
    const response = await axios.get('/api/reports/filters')
    return response.data
  },

  async getReportData(query) {
    const response = await axios.get(`/api/reports/data?${query}`)
    return response.data
  },

  async getAssetDownloads(assetId, days) {
    const response = await axios.get(`/api/reports/asset/${assetId}/downloads?days=${days}`)
    return response.data
  }
}

// ============================================
// Authentication
// ============================================

const handleLogin = async (e) => {
  e.preventDefault()
  
  const email = $('#login-email').value
  const password = $('#login-password').value
  
  try {
    showLoading()
    const result = await api.login(email, password)
    
    if (result.success) {
      state.currentUser = result.user
      localStorage.removeItem('userId') // pre-v2 key, no longer used
      
      // Check if there's a redirect parameter in the URL
      const urlParams = new URLSearchParams(window.location.search)
      const redirectUrl = urlParams.get('redirect')
      
      // Same-site paths only, so ?redirect= can't send an admin off-site.
      if (redirectUrl && redirectUrl.startsWith('/') && !redirectUrl.startsWith('//')) {
        window.location.href = redirectUrl
        return // IMPORTANT: Stop here, don't continue
      } else {
        // Default: the role's home page (area managers: their metrics)
        state.currentPage = window.BCAdmin?.homePage?.() || 'dashboard'
        await loadInitialData()
        showNotification('Hola de nuevo', 'success')
      }
    }
  } catch (error) {
    console.error('Login error:', error)
    showNotification('Email o contraseña incorrectos', 'error')
  } finally {
    // Only hide loading if we're not redirecting
    const urlParams = new URLSearchParams(window.location.search)
    const redirectUrl = urlParams.get('redirect')
    if (!redirectUrl) {
      hideLoading()
    }
  }
}

const handleLogout = async () => {
  try { await api.logout() } catch (e) { /* the cookie expires anyway */ }
  state.currentUser = null
  state.currentPage = 'login'
  localStorage.removeItem('userId')
  render()
}

const handleForgotPassword = async (e) => {
  e.preventDefault()
  
  const email = $('#forgot-email').value.trim()
  
  if (!email) {
    showNotification('Por favor ingresa tu email', 'error')
    return
  }
  
  try {
    showLoading()
    const response = await fetch('/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    })
    
    const result = await response.json()
    
    if (result.success) {
      showNotification('✅ Si el email existe, recibirás instrucciones para recuperar tu contraseña', 'success')
      state.showForgotPasswordModal = false
      render()
    } else {
      showNotification('Error al procesar la solicitud', 'error')
    }
  } catch (error) {
    console.error('Forgot password error:', error)
    showNotification('Error al enviar la solicitud', 'error')
  } finally {
    hideLoading()
  }
}

const handleResetPassword = async (e) => {
  e.preventDefault()
  
  const newPassword = $('#new-password').value
  const confirmPassword = $('#confirm-password').value
  
  if (!newPassword || !confirmPassword) {
    showNotification('Por favor completa todos los campos', 'error')
    return
  }
  
  if (newPassword.length < 6) {
    showNotification('La contraseña debe tener al menos 6 caracteres', 'error')
    return
  }
  
  if (newPassword !== confirmPassword) {
    showNotification('Las contraseñas no coinciden', 'error')
    return
  }
  
  try {
    showLoading()
    const response = await fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        token: state.resetToken, 
        newPassword 
      })
    })
    
    const result = await response.json()
    
    if (result.success) {
      showNotification('✅ Contraseña actualizada exitosamente', 'success')
      state.showResetPasswordForm = false
      state.resetToken = null
      state.currentPage = 'login'
      render()
    } else {
      showNotification(result.message || 'Error al actualizar la contraseña', 'error')
    }
  } catch (error) {
    console.error('Reset password error:', error)
    showNotification('Error al actualizar la contraseña', 'error')
  } finally {
    hideLoading()
  }
}

const checkAuth = async () => {
  localStorage.removeItem('userId') // pre-v2 key, no longer trusted
  try {
    const result = await api.getSession()
    state.currentUser = result.user
    state.currentPage = window.BCAdmin?.homePage?.() || 'dashboard'
    await loadInitialData()
  } catch (error) {
    // 401 = not signed in (or session expired): show the login page.
    state.currentUser = null
  }
}

// ============================================
// Data Loading
// ============================================

const loadInitialData = async () => {
  try {
    showLoading()

    const [brands, materialTypes, labelsData, fileTypes] = await Promise.all([
      api.getBrands(),
      api.getMaterialTypes('en'), // Always use English for Material Types
      api.getLabels().catch(() => []),
      api.getFileTypes().catch(() => [])
    ])
    state.labels = labelsData || []
    state.availableFileTypes = fileTypes || []
    
    // Filter brands based on user's brands_access
    // Admin and marketing see all brands, others see only assigned brands
    // Whoever sees the whole catalogue or assigns lines to users needs them all.
    const perms = state.currentUser.permissions || []
    if (state.currentUser.role === 'admin' || state.currentUser.role === 'marketing' || perms.includes('catalog.all') || perms.includes('users.manage')) {
      state.brands = brands
    } else {
      const userBrandsAccess = state.currentUser.brands_access || []
      if (userBrandsAccess.length === 0) {
        // No brands assigned, show none
        state.brands = []
      } else {
        // Filter to only show assigned brands
        state.brands = brands.filter(brand => userBrandsAccess.includes(brand.id))
      }
    }
    
    state.materialTypes = materialTypes
    
    // Load all assets by default (no filters) — only for roles with a library
    if (perms.includes('assets.manage') || perms.includes('catalog.all') || !perms.length) await loadAssets()
  } catch (error) {
    console.error('Error loading data:', error)
    showNotification('No se pudieron cargar los datos', 'error')
  } finally {
    hideLoading()
  }
}

// ============================================
// Bulk Edit Functions
// ============================================

const toggleBulkEditMode = () => {
  state.bulkEditMode = !state.bulkEditMode
  state.selectedAssets = []  // Clear selections when toggling
  render()
}

const toggleAssetSelection = (assetId) => {
  const index = state.selectedAssets.indexOf(assetId)
  if (index > -1) {
    state.selectedAssets.splice(index, 1)
  } else {
    state.selectedAssets.push(assetId)
  }
  render()
}

const selectAllAssets = () => {
  state.selectedAssets = state.assets.map(a => a.id)
  render()
}

const deselectAllAssets = () => {
  state.selectedAssets = []
  render()
}

const loadAssets = async () => {
  try {
    const filters = {}
    
    if (state.selectedBrand) {
      filters.brand_id = state.selectedBrand.id
    }
    
    if (state.selectedSubBrand) {
      filters.sub_brand_id = state.selectedSubBrand.id
    }
    
    if (state.selectedMaterialType) {
      filters.material_type_id = state.selectedMaterialType.id
    }

    if (state.assetSearch) {
      filters.search = state.assetSearch
    }

    if (state.assetFileTypeFilter) {
      filters.file_type = state.assetFileTypeFilter
    }

    state.assets = await api.getAssets(filters)
    state.assetsLoaded = true
    render()
  } catch (error) {
    console.error('Error loading assets:', error)
    state.assetsLoaded = true
    render()
    showNotification('No se pudieron cargar los materiales', 'error')
  }
}

// ============================================
// Assets Library — Search & Filters
// ============================================

let assetSearchDebounceTimer = null

// Debounced so we don't fire a request on every keystroke
const handleAssetSearchInput = (value) => {
  state.assetSearch = value
  clearTimeout(assetSearchDebounceTimer)
  assetSearchDebounceTimer = setTimeout(() => {
    loadAssets()
  }, 350)
}

const handleAssetFileTypeFilter = (value) => {
  state.assetFileTypeFilter = value
  loadAssets()
}

const handleAssetCategoryFilter = async (materialTypeId) => {
  state.selectedMaterialType = materialTypeId
    ? state.materialTypes.find(mt => mt.id === parseInt(materialTypeId)) || null
    : null
  await loadAssets()
}

const clearAssetFilters = async () => {
  state.assetSearch = ''
  state.assetFileTypeFilter = ''
  state.selectedBrand = null
  state.selectedSubBrand = null
  state.selectedMaterialType = null
  const searchInput = $('#asset-search-input')
  if (searchInput) searchInput.value = ''
  await loadAssets()
}

const loadUsers = async () => {
  try {
    state.users = await api.getUsers()
    render()
  } catch (error) {
    console.error('Error loading users:', error)
    showNotification('No se pudieron cargar los usuarios', 'error')
  }
}

const loadAnalytics = async () => {
  try {
    showLoading()
    const days = state.analyticsData.selectedPeriod
    
    const [stats, topAssets, usersHistory, brandActivity, timeline, allAssets] = await Promise.all([
      api.getAnalyticsStats(days),
      api.getTopAssets(days, 10),
      api.getUsersHistory(days),
      api.getBrandActivity(days),
      api.getTimeline(days),
      api.getAllAssetsAnalytics(days)
    ])
    
    state.analyticsData.stats = stats
    state.analyticsData.topAssets = topAssets.assets
    state.analyticsData.usersHistory = usersHistory.users
    state.analyticsData.brandActivity = brandActivity.brands
    state.analyticsData.timeline = timeline.timeline
    state.analyticsData.allAssets = allAssets.assets
    
    render()
  } catch (error) {
    console.error('Error loading analytics:', error)
    showNotification('No se pudo cargar la actividad', 'error')
  } finally {
    hideLoading()
  }
}

const changeAnalyticsPeriod = async (days) => {
  state.analyticsData.selectedPeriod = days
  await loadAnalytics()
}

const switchAnalyticsTab = (tab) => {
  state.analyticsData.activeTab = tab
  render()
}

const loadUserDetailHistory = async (userId) => {
  try {
    showLoading()
    state.analyticsData.selectedUserId = userId
    state.analyticsData.activeTab = 'user-details'
    
    const days = state.analyticsData.selectedPeriod
    const response = await axios.get(`/api/analytics/user/${userId}/history?days=${days}`)
    
    state.analyticsData.userDetailHistory = response.data.events || []
    render()
  } catch (error) {
    console.error('Error loading user history:', error)
    showNotification('No se pudo cargar el historial', 'error')
  } finally {
    hideLoading()
  }
}

const backToAnalyticsOverview = () => {
  state.analyticsData.activeTab = 'overview'
  state.analyticsData.selectedUserId = null
  state.analyticsData.userDetailHistory = []
  render()
}

// ============================================
// Reports / Informes
// ============================================

const reportsQueryString = () => {
  const s = state.reportsData.selected
  const params = new URLSearchParams()
  params.set('days', s.days)
  if (s.region) params.set('region', s.region)
  if (s.country) params.set('country', s.country)
  if (s.brand_id) params.set('brand_id', s.brand_id)
  return params.toString()
}

const loadReports = async () => {
  try {
    state.reportsData.loading = true
    render()

    // Load filter options once
    if (!state.reportsData.filters.brands.length &&
        !state.reportsData.filters.regions.length &&
        !state.reportsData.filters.countries.length) {
      try {
        const filters = await api.getReportFilters()
        state.reportsData.filters = {
          regions: filters.regions || [],
          countries: filters.countries || [],
          brands: filters.brands || []
        }
      } catch (e) {
        console.error('Error loading report filters:', e)
      }
    }

    const data = await api.getReportData(reportsQueryString())
    state.reportsData.data = data
    state.reportsData.loading = false
    render()
  } catch (error) {
    console.error('Error loading reports:', error)
    state.reportsData.loading = false
    render()
    showNotification('Error al cargar los informes', 'error')
  }
}

const updateReportFilter = (key, value) => {
  state.reportsData.selected[key] = value
  loadReports()
}

const exportReportsExcel = () => {
  window.location.href = `/api/reports/export?${reportsQueryString()}`
}

// Per-asset download detail modal: who downloaded this asset, their email,
// IP and when. Honors the period currently selected in the report filters.
const viewAssetDownloads = async (assetId, assetTitle) => {
  state.reportsData.assetDownloads = {
    open: true,
    loading: true,
    assetId,
    assetTitle,
    events: []
  }
  render()

  try {
    const days = state.reportsData.selected.days
    const data = await api.getAssetDownloads(assetId, days)
    state.reportsData.assetDownloads.events = data.downloads || []
  } catch (error) {
    console.error('Error loading asset downloads:', error)
    showNotification('Error al cargar el detalle de descargas', 'error')
  } finally {
    state.reportsData.assetDownloads.loading = false
    render()
  }
}

const closeAssetDownloadsModal = () => {
  state.reportsData.assetDownloads.open = false
  render()
}

// Draw all report charts (called after the reports page is in the DOM)
const drawReportsCharts = () => {
  if (typeof Chart === 'undefined') return
  const data = state.reportsData.data
  if (!data) return

  const palette = ['#667eea', '#f5576c', '#4facfe', '#43e97b', '#f59e0b', '#a855f7', '#ec4899', '#14b8a6', '#f97316', '#3b82f6']

  // Destroy existing charts to avoid canvas reuse errors
  Object.keys(reportCharts).forEach(k => {
    if (reportCharts[k]) { reportCharts[k].destroy(); reportCharts[k] = null }
  })

  // Timeline (views vs downloads over time)
  const tlEl = document.getElementById('chart-timeline')
  if (tlEl && data.timeline) {
    reportCharts.timeline = new Chart(tlEl, {
      type: 'line',
      data: {
        labels: data.timeline.map(t => t.date),
        datasets: [
          { label: 'Visualizaciones', data: data.timeline.map(t => t.views), borderColor: '#667eea', backgroundColor: 'rgba(102,126,234,0.1)', fill: true, tension: 0.3 },
          { label: 'Descargas', data: data.timeline.map(t => t.downloads), borderColor: '#f5576c', backgroundColor: 'rgba(245,87,108,0.1)', fill: true, tension: 0.3 }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } }
    })
  }

  // Downloads by brand (bar)
  const brandEl = document.getElementById('chart-brand')
  if (brandEl && data.byBrand) {
    reportCharts.brand = new Chart(brandEl, {
      type: 'bar',
      data: {
        labels: data.byBrand.map(b => b.brand_name),
        datasets: [
          { label: 'Descargas', data: data.byBrand.map(b => b.downloads), backgroundColor: '#f5576c' },
          { label: 'Visualizaciones', data: data.byBrand.map(b => b.views), backgroundColor: '#667eea' }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } }, scales: { y: { beginAtZero: true } } }
    })
  }

  // Downloads by region (doughnut)
  const regionEl = document.getElementById('chart-region')
  if (regionEl && data.byRegion) {
    reportCharts.region = new Chart(regionEl, {
      type: 'doughnut',
      data: {
        labels: data.byRegion.map(r => r.region),
        datasets: [{ data: data.byRegion.map(r => r.downloads), backgroundColor: palette }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'right' } } }
    })
  }

  // Downloads by country (horizontal bar)
  const countryEl = document.getElementById('chart-country')
  if (countryEl && data.byCountry) {
    reportCharts.country = new Chart(countryEl, {
      type: 'bar',
      data: {
        labels: data.byCountry.map(r => r.country),
        datasets: [{ label: 'Descargas', data: data.byCountry.map(r => r.downloads), backgroundColor: '#43e97b' }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { beginAtZero: true },
          // Never skip a country label — with a fixed short height Chart.js
          // will hide "crowded" ticks, which reads as missing countries.
          y: { ticks: { autoSkip: false } }
        }
      }
    })
  }
}

const toggleUserHistory = (userId) => {
  if (state.expandedUserId === userId) {
    state.expandedUserId = null
  } else {
    state.expandedUserId = userId
  }
  render()
}

// ============================================
// Navigation
// ============================================

const navigateTo = (page) => {
  state.currentPage = page
  window.BCAdmin?.onNavigate(page)
  
  if (page === 'analytics') {
    loadAnalytics()
  } else if (page === 'reports') {
    loadReports()
  } else {
    render()
  }
}

const selectBrand = async (brand) => {
  state.selectedBrand = brand
  state.selectedSubBrand = null
  state.selectedMaterialType = null
  await loadAssets()
}

const selectMaterialType = async (materialType) => {
  state.selectedMaterialType = materialType
  await loadAssets()
}

// ============================================
// File Upload
// ============================================

let uploadModal = null
let assetEditModal = null
let bulkEditModalOpen = false

const openUploadModal = () => {
  uploadModal = true
  render()
}

const closeUploadModal = () => {
  uploadModal = null
  render()
}

const openBulkEditModal = () => {
  if (state.selectedAssets.length === 0) {
    showNotification('Selecciona al menos un material', 'error')
    return
  }
  bulkEditModalOpen = true
  render()
}

const closeBulkEditModal = () => {
  bulkEditModalOpen = false
  render()
}

const handleBulkEdit = async (e) => {
  e.preventDefault()
  
  if (state.selectedAssets.length === 0) {
    showNotification('No assets selected', 'error')
    return
  }
  
  try {
    showLoading()
    
    // Get selected operation
    const operation = $('#bulk-edit-operation').value
    
    if (operation === 'set_brands') {
      // Get selected brands
      const brandSelect = $('#bulk-edit-brands')
      const selectedOptions = Array.from(brandSelect.selectedOptions)
      const brandIds = selectedOptions.map(option => parseInt(option.value)).filter(id => id && !isNaN(id))
      
      if (brandIds.length === 0) {
        showNotification('Elige al menos una línea', 'error')
        hideLoading()
        return
      }
      
      console.log('🔄 Bulk edit: Setting brands', brandIds, 'for assets:', state.selectedAssets)
      
      // Call bulk edit API
      const response = await api.bulkEditAssets({
        asset_ids: state.selectedAssets,
        operation: 'set_brands',
        brand_ids: brandIds
      })
      
      console.log('✅ Bulk edit response:', response)
      
      // Close modal FIRST
      closeBulkEditModal()
      
      // Exit bulk edit mode
      state.bulkEditMode = false
      state.selectedAssets = []
      
      // Reload assets
      state.assets = await api.getAssets({})
      render()
      
      showNotification(`${response.updated} material(es) actualizado(s)`, 'success')
      
    } else if (operation === 'add_brands') {
      // Add brands to existing ones
      const brandSelect = $('#bulk-edit-brands')
      const selectedOptions = Array.from(brandSelect.selectedOptions)
      const brandIds = selectedOptions.map(option => parseInt(option.value)).filter(id => id && !isNaN(id))
      
      if (brandIds.length === 0) {
        showNotification('Elige al menos una línea', 'error')
        hideLoading()
        return
      }
      
      const response = await api.bulkEditAssets({
        asset_ids: state.selectedAssets,
        operation: 'add_brands',
        brand_ids: brandIds
      })
      
      closeBulkEditModal()
      state.bulkEditMode = false
      state.selectedAssets = []
      state.assets = await api.getAssets({})
      render()
      
      showNotification(`${response.updated} material(es) actualizado(s)`, 'success')
      
    } else if (operation === 'remove_brands') {
      // Remove brands from assets
      const brandSelect = $('#bulk-edit-brands')
      const selectedOptions = Array.from(brandSelect.selectedOptions)
      const brandIds = selectedOptions.map(option => parseInt(option.value)).filter(id => id && !isNaN(id))
      
      if (brandIds.length === 0) {
        showNotification('Elige al menos una línea', 'error')
        hideLoading()
        return
      }
      
      const response = await api.bulkEditAssets({
        asset_ids: state.selectedAssets,
        operation: 'remove_brands',
        brand_ids: brandIds
      })
      
      closeBulkEditModal()
      state.bulkEditMode = false
      state.selectedAssets = []
      state.assets = await api.getAssets({})
      render()
      
      showNotification(`${response.updated} material(es) actualizado(s)`, 'success')
    }
    
  } catch (error) {
    console.error('❌ Error in bulk edit:', error)
    showNotification('No se pudieron actualizar los materiales', 'error')
  } finally {
    hideLoading()
  }
}

const openAssetEditModal = async (assetId) => {
  // Redirect to dedicated edit page instead of opening modal
  window.location.href = `/admin/edit-asset/${assetId}`
}

const closeAssetEditModal = () => {
  assetEditModal = null
  renderModalsContainer()
}

const handleAssetUpdate = async (e) => {
  e.preventDefault()
  
  try {
    showLoading()
    
    console.log('🎯 Starting asset update for ID:', assetEditModal.id)
    console.log('📋 Asset modal data:', assetEditModal)
    
    // Get all form values
    const titleInput = $('#edit-asset-title')
    const descriptionInput = $('#edit-asset-description')
    
    console.log('🔍 DEBUG - Input elements:')
    console.log('  titleInput exists?', !!titleInput)
    console.log('  descriptionInput exists?', !!descriptionInput)
    console.log('  titleInput.value (raw):', titleInput?.value)
    console.log('  descriptionInput.value (raw):', descriptionInput?.value)
    console.log('  titleInput.value length:', titleInput?.value?.length)
    console.log('  descriptionInput.value length:', descriptionInput?.value?.length)
    
    const titleValue = titleInput?.value?.trim()
    const descriptionValue = descriptionInput?.value?.trim()
    
    // Get selected brands (checkboxes)
    const brandIds = Array.from(document.querySelectorAll('input[name="edit_brand_checkbox"]:checked'))
      .map(el => parseInt(el.value)).filter(id => id && !isNaN(id))
    
    // Get selected regions (multi-select)
    const regionSelect = $('#edit-asset-region')
    const selectedRegions = Array.from(regionSelect.selectedOptions)
    const regions = selectedRegions.map(option => option.value).filter(r => r)
    
    const materialTypeValue = $('#edit-asset-material-type')?.value
    const countryValue = $('#edit-asset-country')?.value?.trim()
    const regulatoryValue = $('#edit-asset-regulatory')?.value
    const languageValue = $('#edit-asset-language')?.value
    
    console.log('📝 RAW Form values:')
    console.log('  title:', titleValue, typeof titleValue, `(length: ${titleValue?.length})`)
    console.log('  description:', descriptionValue, typeof descriptionValue, `(length: ${descriptionValue?.length})`)
    console.log('  brandIds:', brandIds)
    console.log('  materialType:', materialTypeValue, typeof materialTypeValue)
    console.log('  regions:', regions)
    console.log('  country:', countryValue, typeof countryValue)
    console.log('  regulatory:', regulatoryValue, typeof regulatoryValue)
    console.log('  language:', languageValue, typeof languageValue)
    
    // Validate required fields
    if (!titleValue) {
      console.error('❌ Title is empty!')
      showNotification('Title is required', 'error')
      hideLoading()
      return
    }
    
    // Helper function to safely parse values
    const safeValue = (val) => {
      if (val === undefined || val === null || val === '' || val === 'undefined' || val === 'null') {
        return null
      }
      return val
    }
    
    const safeInt = (val) => {
      const cleaned = safeValue(val)
      if (cleaned === null) return null
      const parsed = parseInt(cleaned, 10)
      return isNaN(parsed) ? null : parsed
    }
    
    // Build update data with SAFE validation
    const updateData = {
      title: safeValue(titleValue) || 'Untitled',
      description: safeValue(descriptionValue),
      brand_ids: brandIds,  // ← Array of brand IDs
      material_type_id: safeInt(materialTypeValue),
      regions: regions,  // ← Array of regions
      country: safeValue(countryValue),
      regulatory: safeValue(regulatoryValue) || 'GLOBAL',
      language: safeValue(languageValue) || 'ENG'
    }
    
    console.log('🧹 SANITIZED Update data:')
    console.log('  title:', updateData.title, typeof updateData.title)
    console.log('  description:', updateData.description, typeof updateData.description)
    console.log('  brand_ids:', updateData.brand_ids)
    console.log('  material_type_id:', updateData.material_type_id, typeof updateData.material_type_id)
    console.log('  regions:', updateData.regions)
    console.log('  country:', updateData.country, typeof updateData.country)
    console.log('  regulatory:', updateData.regulatory, typeof updateData.regulatory)
    console.log('  language:', updateData.language, typeof updateData.language)
    
    // FINAL CHECK: verify NO undefined values
    const hasUndefined = Object.entries(updateData).some(([key, value]) => value === undefined)
    if (hasUndefined) {
      console.error('❌ CRITICAL: Update data contains undefined values!', updateData)
      showNotification('Revisa los datos del formulario', 'error')
      hideLoading()
      return
    }
    
    console.log('🔄 Updating asset ID:', assetEditModal.id)
    console.log('📦 Update data:', updateData)
    
    // Call API to update asset
    const response = await api.updateAsset(assetEditModal.id, updateData)
    
    console.log('✅ Update response:', response)
    
    // ✨ UPDATE LOCAL STATE IMMEDIATELY (optimistic update)
    const updatedAssetIndex = state.assets.findIndex(a => a.id === assetEditModal.id)
    if (updatedAssetIndex !== -1) {
      // Update the asset in local state with new values
      state.assets[updatedAssetIndex] = {
        ...state.assets[updatedAssetIndex],
        title: updateData.title,
        description: updateData.description,
        brand_ids: updateData.brand_ids,
        material_type_id: updateData.material_type_id,
        regions: updateData.regions,
        region: updateData.regions.length > 0 ? JSON.stringify(updateData.regions) : null,
        country: updateData.country,
        regulatory: updateData.regulatory,
        language: updateData.language
      }
      console.log('✅ Local state updated for asset', assetEditModal.id)
    }
    
    // Close modal FIRST
    closeAssetEditModal()
    
    // Clear filters to show the updated asset
    state.selectedBrand = null
    state.selectedSubBrand = null
    state.selectedMaterialType = null
    
    // Force re-render with updated local data
    render()
    
    // Show success message immediately
    showNotification('Material guardado', 'success')
    
    // Background: reload from server to sync with DB (after a delay)
    setTimeout(async () => {
      console.log('🔄 Background sync: reloading assets from server...')
      try {
        const freshAssets = await api.getAssets({})
        state.assets = freshAssets
        render()
        console.log('✅ Background sync complete:', freshAssets.length, 'assets')
      } catch (err) {
        console.error('❌ Background sync error:', err)
      }
    }, 1500)  // Wait 1.5 seconds for Cloudflare cache to clear
    
  } catch (error) {
    console.error('❌ Asset update error:', error)
    console.error('Error details:', error.response ? error.response.data : error.message)
    showNotification('No se pudo guardar el material: ' + (error.response?.data?.message || error.message), 'error')
  } finally {
    hideLoading()
  }
}

const handleFileUpload = async (e) => {
  e.preventDefault()
  
  const fileInput = $('#upload-file')
  const file = fileInput.files[0]
  
  if (!file) {
    showNotification('Elige un archivo', 'error')
    return
  }
  
  // Check file size and warn if large
  const fileSizeMB = (file.size / 1024 / 1024).toFixed(2)
  const fileSizeGB = (file.size / 1024 / 1024 / 1024).toFixed(2)
  console.log(`📁 File selected: ${file.name} (${fileSizeMB} MB)`)
  
  // Validate maximum file size (2.5 GB)
  const MAX_FILE_SIZE = 2.5 * 1024 * 1024 * 1024; // 2.5 GB
  if (file.size > MAX_FILE_SIZE) {
    showNotification(`El archivo es demasiado grande (${fileSizeGB} GB). Límite máximo: 2.5 GB`, 'error')
    hideLoading()
    return
  }
  
  // Read the form BEFORE showLoading(): it re-renders the page and the
  // modal, which would reset every field to its default.
  // Get form values
  // Get selected brands (checkboxes)
  const brandIds = Array.from(document.querySelectorAll('input[name="upload_brand_checkbox"]:checked'))
    .map(el => parseInt(el.value)).filter(id => id && !isNaN(id))

  // Default to pbserum (ID: 2) if nothing selected
  if (brandIds.length === 0) {
    brandIds.push(2)
  }
  
  const subBrandValue = $('#upload-subbrand') ? $('#upload-subbrand').value : null
  // Categories in the order they were ticked would be nicer, but list order is
  // predictable: the first one ticked in the list is the main category.
  const categoryIds = Array.from(document.querySelectorAll('input[name="upload_category_checkbox"]:checked'))
    .map(el => parseInt(el.value)).filter(id => id && !isNaN(id))
  const materialTypeValue = categoryIds.length ? String(categoryIds[0]) : ''
  const regionValue = $('#upload-region').value
  const countryValue = $('#upload-country').value
  const regulatoryValue = $('#upload-regulatory').value
  const languageValue = $('#upload-language').value
  
  const formTitle = $('#upload-title').value
  const formDescription = $('#upload-description').value
  window.__bcUploadFile = file // for the automatic thumbnail (admin-tools.js)

  try {
    showLoading()
    
    // Create progress element for large files
    let progressElement = null
    if (file.size > 80 * 1024 * 1024) {
      progressElement = document.createElement('div')
      progressElement.id = 'upload-progress'
      progressElement.className = 'fixed top-4 right-4 z-50 bg-white p-6 rounded-lg shadow-2xl border-2 border-blue-500'
      progressElement.innerHTML = `
        <div class="flex items-center gap-3 mb-3">
          <i class="fas fa-cloud-upload-alt text-2xl text-blue-600"></i>
          <div>
            <div class="font-bold">Subiendo archivo grande</div>
            <div class="text-sm text-gray-600">${file.name}</div>
            <div class="text-xs text-gray-500">${fileSizeMB} MB</div>
          </div>
        </div>
        <div class="w-64 bg-gray-200 rounded-full h-4 mb-2">
          <div id="progress-bar" class="bg-blue-600 h-4 rounded-full transition-all duration-300" style="width: 0%"></div>
        </div>
        <div class="text-center text-sm font-medium">
          <span id="progress-text">0%</span>
        </div>
      `
      document.body.appendChild(progressElement)
    }
    
    // Upload file to R2 with progress callback
    const uploadResult = await api.uploadFile(file, (progress) => {
      if (progressElement) {
        const progressBar = $('#progress-bar')
        const progressText = $('#progress-text')
        if (progressBar) progressBar.style.width = progress + '%'
        if (progressText) progressText.textContent = progress + '%'
      }
    })
    
    // Remove progress element
    if (progressElement) {
      progressElement.remove()
    }
    
    // Create asset record with sanitized data
    const assetData = {
      filename: uploadResult.filename,
      original_filename: file.name,
      title: formTitle || file.name,
      description: formDescription || null,
      file_type: uploadResult.fileType,
      file_size: uploadResult.fileSize,
      file_url: uploadResult.fileUrl,
      brand_ids: brandIds,  // ← Array of brand IDs
      sub_brand_id: subBrandValue && subBrandValue !== '' ? parseInt(subBrandValue) : null,
      material_type_id: materialTypeValue && materialTypeValue !== '' && materialTypeValue !== 'Select type' ? parseInt(materialTypeValue) : null,
      material_type_ids: categoryIds,
      region: regionValue && regionValue !== '' && regionValue !== 'Select region' ? regionValue : null,
      country: countryValue && countryValue !== '' ? countryValue : null,
      regulatory: regulatoryValue && regulatoryValue !== '' ? regulatoryValue : 'GLOBAL',
      language: languageValue && languageValue !== '' ? languageValue : 'ENG',
      created_by: state.currentUser.id
    }
    
    console.log('📝 Upload form values:')
    console.log('  - Title input value:', $('#upload-title').value)
    console.log('  - Description input value:', $('#upload-description').value)
    console.log('🔄 Creating asset with brand_ids:', brandIds)
    console.log('🔄 Creating asset with data:', JSON.stringify(assetData, null, 2))
    
    const createResponse = await api.createAsset(assetData)
    console.log('✅ Asset created:', createResponse)
    
    // Close modal FIRST
    closeUploadModal()
    
    // Clear filters
    state.selectedBrand = null
    state.selectedSubBrand = null
    state.selectedMaterialType = null
    
    console.log('🔄 Reloading assets after creation...')
    
    // Force reload assets from server with cache bypass
    try {
      // Force fresh data with timestamp (already in api.getAssets)
      state.assets = await api.getAssets({})
      console.log('✅ Assets reloaded successfully:', state.assets.length, 'assets')
      render()
      
      // Extra: force refresh after short delay
      setTimeout(async () => {
        console.log('🔄 Double-checking asset data...')
        try {
          const freshAssets = await api.getAssets({})
          state.assets = freshAssets
          render()
          console.log('✅ Double-check complete')
        } catch (err) {
          console.error('❌ Error in double-check:', err)
        }
      }, 500)
      
    } catch (reloadError) {
      console.error('❌ Error reloading assets:', reloadError)
    }
    
    // Show success message AFTER reload
    showNotification('Material subido', 'success')
  } catch (error) {
    console.error('Upload error:', error)
    const detail = error?.response?.data?.error || error?.response?.data?.message || error?.message || 'Error desconocido'
    showNotification('Error al subir el archivo: ' + detail, 'error')
  } finally {
    hideLoading()
  }
}

// ============================================
// User Management
// ============================================

let userModal = null
let passwordModal = null

const openUserModal = (user = null) => {
  if (user) {
    // Parse regions from JSON if present
    let regions = []
    if (user.region) {
      try {
        regions = JSON.parse(user.region)
      } catch (e) {
        // If parsing fails, treat as single region
        regions = [user.region]
      }
    }
    
    // Parse brands_access from JSON if present
    let brandsAccess = []
    if (user.brands_access) {
      try {
        brandsAccess = typeof user.brands_access === 'string' 
          ? JSON.parse(user.brands_access) 
          : user.brands_access
      } catch (e) {
        console.error('Failed to parse brands_access:', e)
        brandsAccess = []
      }
    }
    
    userModal = {
      ...user,
      regions: regions,
      region: user.region, // Keep original for backward compatibility
      brands_access: brandsAccess // Override with parsed array
    }
  } else {
    userModal = { 
      email: '', 
      name: '', 
      role: 'distributor',
      region: '',
      regions: [],
      country: '',
      distributor: '',
      language: 'ENG',
      brands_access: [],
      active: true
    }
  }
  render()
}

const closeUserModal = () => {
  userModal = null
  render()
}

// Export users to Excel
const exportUsersToExcel = async () => {
  try {
    showLoading()
    
    const response = await axios.get('/api/users/export', {
      responseType: 'blob'
    })
    
    // Create blob and download
    const blob = new Blob([response.data], { 
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' 
    })
    
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    
    // Get filename from response headers or use default
    const contentDisposition = response.headers['content-disposition']
    let filename = 'brand-center-users.xlsx'
    if (contentDisposition) {
      const matches = /filename="(.+)"/.exec(contentDisposition)
      if (matches && matches[1]) {
        filename = matches[1]
      }
    }
    
    link.download = filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    window.URL.revokeObjectURL(url)
    
    showNotification('Usuarios exportados', 'success')
  } catch (error) {
    console.error('Error exporting users:', error)
    showNotification('No se pudieron exportar los usuarios', 'error')
  } finally {
    hideLoading()
  }
}

const syncUsersToMailchimp = async () => {
  try {
    // First check Mailchimp configuration status
    const statusResponse = await axios.get('/api/mailchimp/status')
    const mailchimpStatus = statusResponse.data
    
    if (!mailchimpStatus.configured) {
      let message = 'Mailchimp is not configured. Please set the following environment variables:\n\n'
      if (!mailchimpStatus.hasApiKey) message += '- MAILCHIMP_API_KEY\n'
      if (!mailchimpStatus.hasListId) message += '- MAILCHIMP_LIST_ID\n'
      showNotification(message, 'error')
      return
    }

    // Confirm before sync
    if (!confirm('This will sync all active users to Mailchimp list "BrandCenter". Continue?')) {
      return
    }

    showLoading()
    
    // Process in batches to avoid Cloudflare Workers subrequest limit
    let offset = 0
    const limit = 40 // Process 40 users per batch
    let totalSynced = 0
    let totalFailed = 0
    let allErrors = []
    let hasMore = true
    let totalUsers = 0
    
    while (hasMore) {
      const response = await api.syncUsersToMailchimp(offset, limit)
      
      if (!response.success) {
        throw new Error(response.error || 'Unknown error')
      }
      
      totalUsers = response.total
      totalSynced += response.synced
      totalFailed += response.failed
      allErrors = allErrors.concat(response.errors || [])
      hasMore = response.hasMore
      offset = response.nextOffset
      
      // Show progress
      const progress = Math.round((offset / totalUsers) * 100)
      console.log(`Progress: ${progress}% (${offset}/${totalUsers} users processed)`)
    }
    
    const message = `Mailchimp sync completed!\n\nTotal users: ${totalUsers}\nSuccessfully synced: ${totalSynced}\nFailed: ${totalFailed}`
    
    if (totalFailed > 0) {
      // Check if all errors are compliance-related
      const complianceErrors = allErrors.filter(e => e.includes('Compliance State'))
      const technicalErrors = allErrors.filter(e => !e.includes('Compliance State'))
      
      console.error('Mailchimp sync errors:', allErrors)
      
      if (technicalErrors.length === 0) {
        // Only compliance errors - this is expected
        showNotification(
          message + `\n\n⚠️ ${complianceErrors.length} user(s) could not be synced due to Mailchimp compliance state (unsubscribe, bounce, or compliance review).\n\nThese users must be reviewed manually in Mailchimp.`, 
          'success'
        )
      } else {
        // Has technical errors
        showNotification(message + '\n\nCheck console for error details.', 'warning')
      }
    } else {
      showNotification(message, 'success')
    }
    
  } catch (error) {
    console.error('Error syncing to Mailchimp:', error)
    const errorMessage = error.response?.data?.details || error.response?.data?.error || error.message
    showNotification(`Error al sincronizar con Mailchimp: ${errorMessage}`, 'error')
  } finally {
    hideLoading()
  }
}

// Passwords are stored encrypted, so they can't be shown: the admin sets a
// new one or generates one, which is shown once to pass on to the user.
const openPasswordModal = (userId) => {
  const user = (state.users || []).find(u => u.id === userId)
  passwordModal = { userId, userName: user?.name || user?.email || '', generated: null }
  render()
}

const handleGeneratePassword = async () => {
  if (!confirm('¿Generar una contraseña nueva? La actual dejará de funcionar.')) return
  try {
    showLoading()
    const result = await api.generateUserPassword(passwordModal.userId)
    passwordModal = { ...passwordModal, generated: result.newPassword }
    render()
  } catch (error) {
    showNotification('No se pudo generar la contraseña', 'error')
  } finally {
    hideLoading()
  }
}

const copyGeneratedPassword = () => {
  if (!passwordModal?.generated) return
  navigator.clipboard?.writeText(passwordModal.generated)
    .then(() => showNotification('Contraseña copiada', 'success'))
    .catch(() => {})
}

const closePasswordModal = () => {
  passwordModal = null
  render()
}

const handlePasswordChange = async (e) => {
  e.preventDefault()
  
  const newPassword = $('#new-password').value
  
  try {
    showLoading()
    await api.updateUserPassword(passwordModal.userId, newPassword)
    showNotification('Contraseña actualizada', 'success')
    closePasswordModal()
  } catch (error) {
    console.error('Password update error:', error)
    showNotification(error.response?.data?.error || 'No se pudo actualizar la contraseña', 'error')
  } finally {
    hideLoading()
  }
}

const handleUserSubmit = async (e) => {
  e.preventDefault()
  
  // Get selected regions as array
  const regionSelect = $('#user-region')
  const selectedRegions = Array.from(regionSelect.selectedOptions).map(opt => opt.value)
  
  const userData = {
    email: $('#user-email').value,
    name: $('#user-name').value,
    role: $('#user-role').value,
    region: selectedRegions.length > 0 ? JSON.stringify(selectedRegions) : null, // Store as JSON array
    country: $('#user-country').value,
    distributor: $('#user-distributor').value,
    language: $('#user-language').value,
    brands_access: Array.from($$('#user-brands input:checked')).map(cb => parseInt(cb.value)),
    active: $('#user-active')?.checked ?? true
  }
  
  try {
    showLoading()
    
    if (userModal.id) {
      await api.updateUser(userModal.id, userData)
      showNotification('Usuario guardado', 'success')
    } else {
      await api.createUser(userData)
      showNotification('Usuario creado', 'success')
    }
    
    closeUserModal()
    await loadUsers()
  } catch (error) {
    console.error('User save error:', error)
    showNotification('No se pudo guardar el usuario', 'error')
  } finally {
    hideLoading()
  }
}

const handleDeactivateUser = async (userId) => {
  if (!confirm('¿Inactivar este usuario?\n\nEl usuario quedará bloqueado y no podrá iniciar sesión. Sus datos se conservan.')) return
  try {
    showLoading()
    await api.deactivateUser(userId)
    showNotification('Usuario inactivado. No puede volver a iniciar sesión.', 'success')
    await loadUsers()
  } catch (error) {
    console.error('Deactivate error:', error)
    showNotification('Error al inactivar el usuario', 'error')
  } finally {
    hideLoading()
  }
}

const handleActivateUser = async (userId) => {
  if (!confirm('¿Reactivar este usuario?\n\nPodrá volver a iniciar sesión con sus credenciales.')) return
  try {
    showLoading()
    await api.activateUser(userId)
    showNotification('Usuario reactivado correctamente.', 'success')
    await loadUsers()
  } catch (error) {
    console.error('Activate error:', error)
    showNotification('Error al activar el usuario', 'error')
  } finally {
    hideLoading()
  }
}

const handleDeleteUser = async (userId, userName) => {
  const msg = `⚠️ ELIMINAR PERMANENTEMENTE\n\nUsuario: ${userName || 'este usuario'}\n\nEsta acción eliminará al usuario y TODOS sus registros de forma IRREVERSIBLE.\n\n¿Estás completamente seguro?`
  if (!confirm(msg)) return
  try {
    showLoading()
    await api.deleteUser(userId)
    showNotification('Usuario eliminado permanentemente.', 'success')
    await loadUsers()
  } catch (error) {
    console.error('Delete error:', error)
    showNotification('Error al eliminar el usuario', 'error')
  } finally {
    hideLoading()
  }
}

// Deleting is deferred: the material disappears at once and the toast offers
// "Deshacer" for a few seconds; only then is it really deleted (also if the
// page is closed in the meantime).
const pendingAssetDeletes = new Map()
const commitAssetDelete = async (assetId, keepalive = false) => {
  const pending = pendingAssetDeletes.get(assetId)
  if (!pending) return
  pendingAssetDeletes.delete(assetId)
  clearTimeout(pending.timer)
  if (keepalive) {
    fetch(`/api/assets/${assetId}`, { method: 'DELETE', credentials: 'same-origin', keepalive: true }).catch(() => {})
    return
  }
  try {
    await api.deleteAsset(assetId)
  } catch (error) {
    console.error('Delete error:', error)
    state.assets.splice(Math.min(pending.index, state.assets.length), 0, pending.asset)
    render()
    showNotification('No se pudo borrar el material', 'error')
  }
}
window.addEventListener('pagehide', () => {
  Array.from(pendingAssetDeletes.keys()).forEach((id) => commitAssetDelete(id, true))
})

const handleDeleteAsset = (assetId) => {
  const index = (state.assets || []).findIndex((a) => a.id === assetId)
  if (index < 0 || pendingAssetDeletes.has(assetId)) return
  const asset = state.assets[index]
  state.assets.splice(index, 1)
  state.selectedAssets = (state.selectedAssets || []).filter((id) => id !== assetId)
  if (typeof closeAssetEditModal === 'function' && state.editingAsset?.id === assetId) closeAssetEditModal()
  render()
  const UNDO_MS = 8000
  const timer = setTimeout(() => commitAssetDelete(assetId), UNDO_MS + 300)
  pendingAssetDeletes.set(assetId, { timer, asset, index })
  const title = asset.title || asset.original_filename || 'Material'
  showUndoToast(`«${title.length > 40 ? title.slice(0, 40) + '…' : title}» borrado`, () => {
    const pending = pendingAssetDeletes.get(assetId)
    if (!pending) return
    clearTimeout(pending.timer)
    pendingAssetDeletes.delete(assetId)
    state.assets.splice(Math.min(pending.index, state.assets.length), 0, pending.asset)
    render()
    showNotification('Material recuperado')
  }, UNDO_MS)
}

// ============================================
// Brand Management
// ============================================

let brandModal = null

const openBrandModal = (brand = null) => {
  brandModal = brand || {
    name: '',
    display_name: '',
    description: '',
    logo_url: '',
    color: '#0ea5e9'
  }
  render()
}

const closeBrandModal = () => {
  brandModal = null
  render()
}

const handleBrandSubmit = async (e) => {
  e.preventDefault()
  
  const brandData = {
    name: $('#brand-name').value,
    display_name: $('#brand-display-name').value,
    description: $('#brand-description').value,
    logo_url: $('#brand-logo-url').value,
    color: $('#brand-color').value
  }
  
  try {
    showLoading()
    
    if (brandModal.id) {
      await api.updateBrand(brandModal.id, brandData)
      showNotification('Línea guardada', 'success')
    } else {
      await api.createBrand(brandData)
      showNotification('Línea creada', 'success')
    }
    
    closeBrandModal()
    await loadInitialData()
  } catch (error) {
    console.error('Brand save error:', error)
    showNotification('No se pudo guardar la línea', 'error')
  } finally {
    hideLoading()
  }
}

const handleDeleteBrand = async (brandId) => {
  if (!confirm('Are you sure you want to delete this brand?')) return
  
  try {
    showLoading()
    await api.deleteBrand(brandId)
    showNotification('Línea borrada', 'success')
    await loadInitialData()
  } catch (error) {
    console.error('Delete error:', error)
    showNotification('No se pudo borrar la línea', 'error')
  } finally {
    hideLoading()
  }
}

// ============================================
// Material Type Management
// ============================================

let materialTypeModal = null

const openMaterialTypeModal = (materialType = null) => {
  materialTypeModal = materialType || {
    name: '',
    display_name_en: '',
    display_name_es: '',
    description: '',
    icon: 'fa-file',
    sort_order: 999
  }
  render()
}

const closeMaterialTypeModal = () => {
  materialTypeModal = null
  render()
}

const handleMaterialTypeSubmit = async (e) => {
  e.preventDefault()
  
  const materialTypeData = {
    name: $('#material-type-name').value,
    display_name_en: $('#material-type-display-en').value,
    display_name_es: $('#material-type-display-es').value,
    description: $('#material-type-description').value,
    icon: $('#material-type-icon').value,
    sort_order: parseInt($('#material-type-sort-order').value)
  }
  
  try {
    showLoading()
    
    if (materialTypeModal.id) {
      await api.updateMaterialType(materialTypeModal.id, materialTypeData)
      showNotification('Categoría guardada', 'success')
    } else {
      await api.createMaterialType(materialTypeData)
      showNotification('Categoría creada', 'success')
    }
    
    closeMaterialTypeModal()
    await loadInitialData()
  } catch (error) {
    console.error('Material type save error:', error)
    showNotification('No se pudo guardar la categoría', 'error')
  } finally {
    hideLoading()
  }
}

const handleDeleteMaterialType = async (typeId) => {
  if (!confirm('Are you sure you want to delete this material type?')) return
  
  try {
    showLoading()
    await api.deleteMaterialType(typeId)
    showNotification('Categoría borrada', 'success')
    await loadInitialData()
  } catch (error) {
    console.error('Delete error:', error)
    showNotification('No se pudo borrar la categoría', 'error')
  } finally {
    hideLoading()
  }
}

// Continue with existing code...

// ============================================
// RENDERING FUNCTIONS
// ============================================

// ---- v2 shell helpers ----
const adEscape = (value) => String(value == null ? '' : value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;')

const AD_ROLE_LABELS = { admin: 'Administrador', marketing: 'Marketing', distributor: 'Distribuidor', agency: 'Agencia', area_manager: 'Area manager' }

const adInitials = (name) => String(name || '?')
  .trim()
  .split(/\s+/)
  .slice(0, 2)
  .map((part) => part.charAt(0).toUpperCase())
  .join('') || '?'

const renderLoginPage = () => {
  return `
    <div class="ad-login">
      <div class="ad-login__card">
        <div class="ad-login__brand">
          <img src="/static/v2/brand/pbserum-logo.svg" alt="PBSerum" class="bc-wordmark" width="140" height="25" />
          <div>
            <span class="ad-login__name">Brand Center</span>
            <span class="ad-login__area">Panel de administración</span>
          </div>
        </div>

        <h1 class="ad-login__title">Inicia sesión</h1>
        <p class="ad-login__subtitle">Gestiona materiales, usuarios e informes del Brand Center.</p>

        <form onsubmit="handleLogin(event)" class="ad-login__form">
          <div class="form-group">
            <label class="form-label" for="login-email">Email</label>
            <input id="login-email" type="email" required autocomplete="username" class="form-input" placeholder="nombre@pbserum.com" />
          </div>

          <div class="form-group">
            <label class="form-label" for="login-password">Contraseña</label>
            <input id="login-password" type="password" required autocomplete="current-password" class="form-input" placeholder="Tu contraseña" />
          </div>

          <button type="submit" class="btn-login">
            Entrar <i class="fas fa-arrow-right"></i>
          </button>

          <a href="#" class="ad-login__link" onclick="state.showForgotPasswordModal = true; render(); return false;">¿Has olvidado tu contraseña?</a>
        </form>
      </div>
      <p class="ad-login__foot">¿Eres distribuidor? <a href="/login">Entra al catálogo</a></p>
    </div>
  `
}

const renderHeader = () => {
  const user = state.currentUser || {}
  return `
    <header class="app-header ad-header">
      <div class="ad-header__inner">
        <button type="button" class="ad-icon-btn ux-nav-toggle" id="ux-nav-toggle" onclick="BCAdmin.nav.toggle()" aria-label="Menú" aria-expanded="false" aria-controls="ad-sidebar"><i class="fas fa-bars"></i></button>
        <a href="#" class="ad-header__brand" onclick="navigateTo('dashboard'); return false;">
          <img src="/static/v2/brand/pbserum-logo.svg" alt="PBSerum" class="bc-wordmark" width="124" height="22" />
          <span class="ad-header__text">
            <span class="ad-header__name">Brand Center</span>
            <span class="ad-header__area">Panel de administración</span>
          </span>
        </a>

        <div class="ad-header__actions">
          <button type="button" class="ux-search-trigger" onclick="BCAdmin.palette.open()" aria-label="Búsqueda rápida">
            <i class="fas fa-magnifying-glass" aria-hidden="true"></i><span>Buscar…</span><kbd>${/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'} K</kbd>
          </button>
          <a href="/catalog-v2" target="_blank" rel="noopener" class="ad-header__link" title="Abrir el catálogo tal como lo ven los distribuidores">
            <i class="fas fa-store"></i><span>Ver catálogo</span>
          </a>
          <div class="ad-user">
            <span class="ad-user__avatar">${adEscape(adInitials(user.name))}</span>
            <span class="ad-user__text">
              <span class="ad-user__name">${adEscape(user.name)}</span>
              <span class="ad-user__role">${adEscape(AD_ROLE_LABELS[user.role] || user.role)}</span>
            </span>
          </div>
          <button onclick="handleLogout()" class="ad-icon-btn" title="Cerrar sesión" aria-label="Cerrar sesión">
            <i class="fas fa-arrow-right-from-bracket"></i>
          </button>
        </div>
      </div>
    </header>
  `
}

const renderSidebar = () => {
  // Menus follow the role's permissions (see /api/roles), not its name.
  const perms = state.currentUser.permissions || []
  const has = (p) => perms.includes(p)
  const wholeOrg = (state.currentUser.scope || 'all') === 'all'
  const isAdmin = state.currentUser.role === 'admin'
  const navItem = (page, icon, label) => `
    <li class="sidebar-item">
      <a href="#" onclick="navigateTo('${page}'); return false;" class="sidebar-link ${state.currentPage === page ? 'active' : ''}" ${state.currentPage === page ? 'aria-current="page"' : ''}>
        <i class="fas ${icon}"></i>
        <span>${label}</span>
      </a>
    </li>
  `
  // Collapsible groups, like the catalogue filters: closed by default, the
  // group of the current page opens itself, and what you open is remembered.
  const navGroup = (title, items) => {
    if (!items.length) return ''
    const key = title.toLowerCase()
    const html = items.join('')
    const current = html.includes('aria-current="page"')
    const open = current || (window.BCAdmin?.nav?.isOpen?.(key) ?? false)
    const id = `nav-group-${key.normalize('NFD').replace(/[^a-z]/g, '')}`
    return `
    <div class="sidebar-section ux-navgroup ${open ? 'is-open' : ''} ${current ? 'has-current' : ''}">
      <button type="button" class="ux-navgroup__head" aria-expanded="${open}" aria-controls="${id}" onclick="BCAdmin.nav.group('${key}', this)">
        <span class="sidebar-title">${title}</span>
        <i class="fas fa-chevron-down ux-navgroup__chev" aria-hidden="true"></i>
      </button>
      <ul class="sidebar-menu" id="${id}" ${open ? '' : 'hidden'}>${html}</ul>
    </div>
  `
  }

  // The brand/category shortcuts filter the asset library; they live in
  // collapsible groups so the main navigation stays short.
  return `
    <div class="ux-nav-scrim" onclick="BCAdmin.nav.toggle(false)"></div>
    <aside class="app-sidebar ad-sidebar" id="ad-sidebar">
      ${has('assets.manage') || has('catalog.all') ? navGroup('General', [
        navItem('dashboard', 'fa-house', 'Inicio'),
        navItem('assets', 'fa-folder-open', 'Biblioteca de materiales'),
      ]) : ''}
      ${has('taxonomy.manage') ? navGroup('Contenido', [
        navItem('brands', 'fa-tags', 'Marcas y líneas'),
        navItem('categories', 'fa-layer-group', 'Categorías'),
        navItem('labels', 'fa-bookmark', 'Etiquetas'),
        navItem('geo', 'fa-earth-europe', 'Regiones y países'),
      ]) : ''}
      ${has('assets.manage') || has('comms.manage') ? navGroup('Herramientas', [
        ...(has('assets.manage') ? [navItem('quality', 'fa-clipboard-check', 'Calidad del catálogo'), navItem('kits', 'fa-box-open', 'Kits')] : []),
        ...(has('comms.manage') && wholeOrg ? [navItem('digest', 'fa-envelope-open-text', 'Resumen por email')] : []),
      ]) : ''}
      ${has('users.view') || has('roles.manage') ? navGroup('Personas', [
        ...(has('users.view') ? [navItem('users', 'fa-users', wholeOrg ? 'Usuarios' : 'Mis distribuidores')] : []),
        ...(has('roles.manage') ? [navItem('roles', 'fa-user-shield', 'Roles y permisos')] : []),
      ]) : ''}
      ${has('analytics.view') ? navGroup('Datos', [
        navItem('zone', 'fa-map-location-dot', wholeOrg ? 'Métricas por zona' : 'Métricas de mi zona'),
        ...(wholeOrg ? [navItem('analytics', 'fa-chart-line', 'Actividad'), navItem('reports', 'fa-chart-pie', 'Informes')] : []),
      ]) : ''}
      ${navGroup('Ayuda', [
        navItem('instructions', 'fa-book-open', 'Guía de uso'),
      ])}

    </aside>
  `
}

const renderDashboard = () => {
  return `
    <div class="page-header">
      <h1 class="page-title">Hola, ${adEscape(String(state.currentUser.name || '').split(' ')[0])}</h1>
      <p class="page-subtitle">Resumen del Brand Center: materiales, marcas y categorías.</p>
    </div>
    
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-header">
          <div>
            <div class="stat-label">Materiales</div>
            <div class="stat-value">${state.assets.length}</div>
          </div>
          <div class="stat-icon blue">
            <i class="fas fa-file-alt"></i>
          </div>
        </div>
      </div>
      
      <div class="stat-card">
        <div class="stat-header">
          <div>
            <div class="stat-label">Marcas</div>
            <div class="stat-value">${state.brands.length}</div>
          </div>
          <div class="stat-icon purple">
            <i class="fas fa-tags"></i>
          </div>
        </div>
      </div>
      
      <div class="stat-card">
        <div class="stat-header">
          <div>
            <div class="stat-label">Categorías</div>
            <div class="stat-value">${state.materialTypes.length}</div>
          </div>
          <div class="stat-icon green">
            <i class="fas fa-layer-group"></i>
          </div>
        </div>
      </div>
    </div>
    
    <div style="margin-bottom: 3rem;">
      <h2 style="font-size: 1.75rem; font-weight: 700; margin-bottom: 1.5rem; color: var(--gray-900);">Marcas</h2>
      <div class="brand-grid">
        ${state.brands.map(brand => `
          <div class="brand-card" style="--brand-color: ${brand.color}" onclick="selectBrand(${JSON.stringify(brand).replace(/"/g, '&quot;')}); navigateTo('assets')">
            <div class="brand-icon" style="background-color: ${brand.color}">
              <i class="fas fa-cube"></i>
            </div>
            <h3 class="brand-name">${brand.display_name}</h3>
            <p class="brand-description">${brand.description || 'Brand materials and assets'}</p>
          </div>
        `).join('')}
      </div>
    </div>
    
    <div>
      <h2 style="font-size: 1.75rem; font-weight: 700; margin-bottom: 1.5rem; color: var(--gray-900);">Categorías de material</h2>
      <div class="material-grid">
        ${state.materialTypes.map(type => `
          <div class="material-card" onclick="selectMaterialType(${JSON.stringify(type).replace(/"/g, '&quot;')}); navigateTo('assets')">
            <div class="material-icon">
              <i class="fas ${type.icon}"></i>
            </div>
            <div class="material-name">${type.display_name}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `
}

const renderAssetsPage = () => {
  return `
    <div class="page-header">
      <div>
        <h1 class="page-title">Biblioteca de materiales</h1>
        <p class="page-subtitle">
          ${state.selectedBrand ? `Marca: ${state.selectedBrand.display_name}` : 'Todas las marcas'}
          ${state.selectedMaterialType ? ` | ${state.selectedMaterialType.display_name}` : ''}
        </p>
      </div>
      
      ${state.currentUser.role === 'admin' || state.currentUser.role === 'marketing' ? `
        <div class="page-actions" style="display: flex; gap: 0.75rem;">
          ${state.bulkEditMode ? `
            <button onclick="toggleBulkEditMode()" class="btn-secondary">
              <i class="fas fa-times"></i>
              Cancelar edición múltiple
            </button>
            <button onclick="openBulkEditModal()" class="btn-primary" ${state.selectedAssets.length === 0 ? 'disabled' : ''}>
              <i class="fas fa-edit"></i>
              Editar ${state.selectedAssets.length} seleccionados
            </button>
          ` : `
            <button onclick="toggleBulkEditMode()" class="btn-secondary">
              <i class="fas fa-check-square"></i>
              Edición múltiple
            </button>
            <button onclick="BCAdmin.multi.open()" class="btn-secondary">
              <i class="fas fa-layer-group"></i>
              Subida múltiple
            </button>
            <button onclick="openUploadModal()" class="btn-primary">
              <i class="fas fa-upload"></i>
              Subir material
            </button>
          `}
        </div>
      ` : ''}
    </div>

    <!-- Search & Filters -->
    <div style="background: white; border-radius: 12px; padding: 1rem 1.25rem; margin-bottom: 1.5rem; box-shadow: 0 1px 3px rgba(0,0,0,0.1); display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: center;">
      <div style="position: relative; flex: 1 1 260px; min-width: 220px;">
        <i class="fas fa-search" style="position: absolute; left: 0.85rem; top: 50%; transform: translateY(-50%); color: #a0aec0; font-size: 0.9rem;"></i>
        <input
          id="asset-search-input"
          type="text"
          value="${state.assetSearch}"
          oninput="handleAssetSearchInput(this.value)"
          placeholder="Buscar por nombre o ID..."
          class="form-input"
          style="padding-left: 2.25rem; width: 100%;"
        />
      </div>

      <select onchange="handleAssetCategoryFilter(this.value)" class="form-input" style="width: auto; min-width: 180px;">
        <option value="">Todas las categorías</option>
        ${state.materialTypes.map(type => `
          <option value="${type.id}" ${state.selectedMaterialType?.id === type.id ? 'selected' : ''}>${type.display_name}</option>
        `).join('')}
      </select>

      <select onchange="handleAssetFileTypeFilter(this.value)" class="form-input" style="width: auto; min-width: 160px;">
        <option value="">Todos los tipos</option>
        ${state.availableFileTypes.map(ft => `
          <option value="${ft.file_type}" ${state.assetFileTypeFilter === ft.file_type ? 'selected' : ''}>${ft.file_type.toUpperCase()} (${ft.count})</option>
        `).join('')}
      </select>

      ${(state.assetSearch || state.assetFileTypeFilter || state.selectedBrand || state.selectedMaterialType) ? `
        <button onclick="clearAssetFilters()" class="btn-secondary" style="white-space: nowrap;">
          <i class="fas fa-times-circle"></i> Limpiar filtros
        </button>
      ` : ''}

      <span style="margin-left: auto; color: #718096; font-size: 0.875rem; white-space: nowrap;">
        ${state.assets.length} resultado${state.assets.length === 1 ? '' : 's'}
      </span>
    </div>

    ${state.assets.length === 0 ? `
      <div class="empty-state">
        <div class="empty-icon">
          <i class="fas fa-folder-open"></i>
        </div>
        ${(state.assetSearch || state.assetFileTypeFilter || state.selectedBrand || state.selectedMaterialType) ? `
          <h3 class="empty-title">Nada con estos filtros</h3>
          <p class="empty-description">Prueba otra búsqueda o quita los filtros</p>
        ` : `
          <h3 class="empty-title">Todavía no hay materiales</h3>
          <p class="empty-description">Sube el primero para empezar</p>
        `}
      </div>
    ` : `
      <div class="asset-grid">
        ${state.assets.map(asset => `
          <div class="asset-card" style="position: relative; ${asset.status === 'draft' ? 'opacity: 0.85;' : ''}">
            ${state.bulkEditMode ? `
              <div style="position: absolute; top: 0.75rem; left: 0.75rem; z-index: 10;">
                <input
                  type="checkbox"
                  id="asset-checkbox-${asset.id}"
                  ${state.selectedAssets.includes(asset.id) ? 'checked' : ''}
                  onchange="toggleAssetSelection(${asset.id})"
                  style="width: 20px; height: 20px; cursor: pointer; accent-color: var(--primary-600);"
                />
              </div>
            ` : ''}
            ${asset.status === 'draft' ? `
              <div style="position: absolute; top: 0.75rem; right: 0.75rem; z-index: 10; background: #f59e0b; color: #ffffff; font-size: 0.65rem; font-weight: 800; padding: 0.2rem 0.5rem; border-radius: 4px; letter-spacing: 0.08em; text-transform: uppercase; pointer-events: none;">
                BORRADOR
              </div>
            ` : ''}

            <div class="asset-thumbnail" style="position: relative;">
              ${asset.thumbnail_url ? `
                <img src="${asset.thumbnail_url}" alt="${asset.title || asset.original_filename}" style="width: 100%; height: 100%; object-fit: cover;" loading="lazy" />
              ` : asset.file_type && asset.file_type.includes('image') ? `
                <img src="${asset.file_url}" alt="${asset.title || asset.original_filename}" style="width: 100%; height: 100%; object-fit: cover;" loading="lazy" />
              ` : `
                <i class="fas ${getFileIcon(asset.file_type)} ${getFileIconColor(asset.file_type)}"></i>
              `}
              ${asset.labels && asset.labels.length > 0 ? `
                <div style="position: absolute; bottom: 0.5rem; left: 0.5rem; display: flex; flex-direction: column; gap: 0.25rem; z-index: 5;">
                  ${asset.labels.map(label => `
                    <span style="display: inline-block; background-color: ${label.color}; color: ${label.text_color}; font-size: 0.65rem; font-weight: 800; padding: 0.2rem 0.55rem; border-radius: 4px; letter-spacing: 0.06em; text-transform: uppercase; pointer-events: none; box-shadow: 0 1px 3px rgba(0,0,0,0.25);">
                      ${label.name}
                    </span>
                  `).join('')}
                </div>
              ` : ''}
            </div>
            
            <div class="asset-body">
              <h4 class="asset-title">${asset.title || asset.original_filename}</h4>
              
              ${asset.description ? `
                <p style="font-size: 0.875rem; color: var(--gray-600); margin: 0.5rem 0 1rem 0; line-height: 1.4;">
                  ${asset.description}
                </p>
              ` : ''}
              
              <div class="asset-meta">
                <span>${formatFileSize(asset.file_size)}</span>
                <span>${formatDate(asset.created_at)}</span>
              </div>
              
              <div class="asset-actions" style="display: grid; grid-template-columns: ${state.currentUser.role === 'admin' ? 'auto 1fr 1fr auto' : state.currentUser.role === 'marketing' ? 'auto 1fr 1fr' : 'auto 1fr'}; gap: 0.5rem; margin-top: 1rem;">
                <button onclick="copyAssetLink(${asset.id})" class="btn-icon-only" style="background: white; border: 2px solid #e2e8f0; color: #4a5568; padding: 0.625rem; border-radius: 8px; cursor: pointer; transition: all 0.2s; display: flex; align-items: center; justify-content: center; min-width: 40px;" title="Copiar enlace">
                  <i class="fas fa-link"></i>
                </button>
                ${state.currentUser.role === 'admin' || state.currentUser.role === 'marketing' ? `
                  <button onclick="openAssetEditModal(${asset.id})" class="btn-secondary" style="background: white; border: 2px solid #e2e8f0; color: #002f57; padding: 0.625rem 1rem; border-radius: 8px; cursor: pointer; transition: all 0.2s; display: flex; align-items: center; justify-content: center; gap: 0.5rem; font-weight: 600; font-size: 0.875rem;">
                    <i class="fas fa-edit"></i>
                    Editar
                  </button>
                ` : ''}
                <a href="${asset.file_url}" download class="btn-download" id="download-asset-${asset.id}" data-asset-id="${asset.id}" style="background: linear-gradient(135deg, #002f57 0%, #004080 100%); color: white; padding: 0.625rem 1rem; border-radius: 8px; text-decoration: none; transition: all 0.2s; display: flex; align-items: center; justify-content: center; gap: 0.5rem; font-weight: 600; font-size: 0.875rem;">
                  <i class="fas fa-download"></i>
                  Descargar
                </a>
                ${state.currentUser.role === 'admin' ? `
                  <button onclick="handleDeleteAsset(${asset.id})" class="btn-delete" style="background: #dc2626; color: white; border: none; padding: 0.625rem; border-radius: 8px; cursor: pointer; transition: all 0.2s; display: flex; align-items: center; justify-content: center; min-width: 40px;" title="Borrar">
                    <i class="fas fa-trash"></i>
                  </button>
                ` : ''}
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    `}
  `
  
  // Add download tracking listeners after rendering
  setTimeout(() => {
    document.querySelectorAll('[id^="download-asset-"]').forEach(btn => {
      btn.addEventListener('click', function(e) {
        const assetId = this.getAttribute('data-asset-id')
        if (assetId) {
          trackDownload(assetId)
        }
      })
    })
  }, 100)
}

const renderInstructionsPage = () => {
  return `
    <div class="page-header">
      <div>
        <h1 class="page-title">
          <i class="fas fa-book-open" style="margin-right: 0.75rem; color: var(--primary-600);"></i>
          Guía de uso
        </h1>
        <p class="page-subtitle">Cómo gestionar el Brand Center paso a paso.</p>
      </div>
    </div>
    
    <div style="max-width: 900px;">
      <!-- VIDEO TUTORIALS -->
      <div style="background: white; border-radius: 12px; padding: 2rem; margin-bottom: 1.5rem; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
        <h2 style="font-size: 1.5rem; font-weight: 700; color: var(--gray-900); margin-bottom: 1.5rem; display: flex; align-items: center; gap: 0.75rem;">
          <i class="fas fa-video" style="color: var(--primary-600);"></i>
          Video Tutorials
        </h2>
        
        <!-- Video Grid -->
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 1.5rem;">
          
          <!-- English Video -->
          <div style="background: #f9fafb; border-radius: 12px; overflow: hidden; border: 2px solid #e5e7eb;">
            <div style="position: relative; padding-top: 56.25%; background: #000;">
              <video 
                controls 
                style="position: absolute; top: 0; left: 0; width: 100%; height: 100%;"
                poster="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='640' height='360'%3E%3Crect fill='%23002f57' width='640' height='360'/%3E%3Ctext fill='white' font-size='24' font-family='Arial' x='50%25' y='50%25' text-anchor='middle' dy='.3em'%3ETraining%3C/text%3E%3C/svg%3E">
                <source src="https://brandcenter.pbserum.com/api/files/Brand Center  ENG.mp4" type="video/mp4">
                Your browser does not support the video tag.
              </video>
            </div>
            <div style="padding: 1.5rem;">
              <h3 style="font-size: 1.125rem; font-weight: 600; color: var(--gray-900); margin: 0 0 0.75rem 0;">
                Brand Center Video ENG
              </h3>
              <p style="color: var(--gray-600); font-size: 0.9rem; line-height: 1.6; margin: 0 0 1rem 0;">
                Learn how to easily navigate the Brand Center platform in this tutorial video. Discover where to find assets, how to download official materials, and how to make the most of all available tools.
              </p>
              <div style="display: flex; justify-content: space-between; align-items: center; padding-top: 1rem; border-top: 1px solid #e5e7eb;">
                <span style="font-size: 0.875rem; color: var(--gray-500);">26.81 MB</span>
                <a href="https://brandcenter.pbserum.com/api/files/Brand Center  ENG.mp4" download class="btn btn-primary" style="display: inline-flex; align-items: center; gap: 0.5rem; padding: 0.5rem 1rem; font-size: 0.875rem;">
                  <i class="fas fa-download"></i>
                  Download
                </a>
              </div>
            </div>
          </div>
          
          <!-- Spanish Video -->
          <div style="background: #f9fafb; border-radius: 12px; overflow: hidden; border: 2px solid #e5e7eb;">
            <div style="position: relative; padding-top: 56.25%; background: #000;">
              <video 
                controls 
                style="position: absolute; top: 0; left: 0; width: 100%; height: 100%;"
                poster="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='640' height='360'%3E%3Crect fill='%23002f57' width='640' height='360'/%3E%3Ctext fill='white' font-size='24' font-family='Arial' x='50%25' y='50%25' text-anchor='middle' dy='.3em'%3ETraining%3C/text%3E%3C/svg%3E">
                <source src="https://brandcenter.pbserum.com/api/files/Brand Center  ESP.mp4" type="video/mp4">
                Your browser does not support the video tag.
              </video>
            </div>
            <div style="padding: 1.5rem;">
              <h3 style="font-size: 1.125rem; font-weight: 600; color: var(--gray-900); margin: 0 0 0.75rem 0;">
                Brand Center Video Guía ESP
              </h3>
              <p style="color: var(--gray-600); font-size: 0.9rem; line-height: 1.6; margin: 0 0 1rem 0;">
                Aprende a navegar fácilmente por la plataforma del Brand Center en este vídeo tutorial. Descubre dónde encontrar recursos de marca, cómo descargar materiales oficiales y cómo aprovechar todas las herramientas disponibles.
              </p>
              <div style="display: flex; justify-content: space-between; align-items: center; padding-top: 1rem; border-top: 1px solid #e5e7eb;">
                <span style="font-size: 0.875rem; color: var(--gray-500);">26.78 MB</span>
                <a href="https://brandcenter.pbserum.com/api/files/Brand Center  ESP.mp4" download class="btn btn-primary" style="display: inline-flex; align-items: center; gap: 0.5rem; padding: 0.5rem 1rem; font-size: 0.875rem;">
                  <i class="fas fa-download"></i>
                  Download
                </a>
              </div>
            </div>
          </div>
          
        </div>
      </div>
      
      <!-- SUBIDA DE ASSETS -->
      <div style="background: white; border-radius: 12px; padding: 2rem; margin-bottom: 1.5rem; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
        <h2 style="font-size: 1.5rem; font-weight: 700; color: var(--gray-900); margin-bottom: 1.5rem; display: flex; align-items: center; gap: 0.75rem;">
          <i class="fas fa-cloud-upload-alt" style="color: var(--primary-600);"></i>
          Asset Upload
        </h2>
        
        <!-- PASO 1 -->
        <div style="margin-bottom: 2rem; padding: 1.5rem; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); border-radius: 10px; color: white;">
          <div style="display: flex; align-items: center; gap: 1rem; margin-bottom: 1rem;">
            <div style="background: white; color: #667eea; width: 48px; height: 48px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 1.5rem; font-weight: 700;">
              1
            </div>
            <h3 style="font-size: 1.25rem; font-weight: 600; margin: 0;">Paso 1: sube el archivo</h3>
          </div>
          <ul style="list-style: none; padding-left: 0; margin: 0;">
            <li style="padding: 0.5rem 0; display: flex; align-items: start;">
              <i class="fas fa-check-circle" style="margin-right: 0.75rem; margin-top: 0.25rem; font-size: 1.125rem;"></i>
              <span><strong>Archivo:</strong> Elige el archivo en tu ordenador</span>
            </li>
            <li style="padding: 0.5rem 0; display: flex; align-items: start;">
              <i class="fas fa-check-circle" style="margin-right: 0.75rem; margin-top: 0.25rem; font-size: 1.125rem;"></i>
              <span><strong>Título y descripción:</strong> Complete these required fields</span>
            </li>
            <li style="padding: 0.5rem 0; display: flex; align-items: start;">
              <i class="fas fa-exclamation-triangle" style="margin-right: 0.75rem; margin-top: 0.25rem; font-size: 1.125rem;"></i>
              <span><strong>No cierres esta pantalla</strong> until Step 2 is completed</span>
            </li>
          </ul>
        </div>
        
        <!-- PASO 2 -->
        <div style="margin-bottom: 2rem; padding: 1.5rem; background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%); border-radius: 10px; color: white;">
          <div style="display: flex; align-items: center; gap: 1rem; margin-bottom: 1rem;">
            <div style="background: white; color: #f5576c; width: 48px; height: 48px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 1.5rem; font-weight: 700;">
              2
            </div>
            <h3 style="font-size: 1.25rem; font-weight: 600; margin: 0;">Paso 2: clasifica el material</h3>
          </div>
          <ul style="list-style: none; padding-left: 0; margin: 0;">
            <li style="padding: 0.5rem 0; display: flex; align-items: start;">
              <i class="fas fa-check-circle" style="margin-right: 0.75rem; margin-top: 0.25rem; font-size: 1.125rem;"></i>
              <span><strong>Elige línea(s):</strong> Choose one or multiple brands</span>
            </li>
            <li style="padding: 0.5rem 0; display: flex; align-items: start;">
              <i class="fas fa-check-circle" style="margin-right: 0.75rem; margin-top: 0.25rem; font-size: 1.125rem;"></i>
              <span><strong>Elige región(es):</strong> Define access regions</span>
            </li>
            <li style="padding: 0.5rem 0; display: flex; align-items: start;">
              <i class="fas fa-check-circle" style="margin-right: 0.75rem; margin-top: 0.25rem; font-size: 1.125rem;"></i>
              <span><strong>Complete remaining options:</strong> Categoría, sublínea, etiquetas…</span>
            </li>
          </ul>
        </div>
        
        <!-- INFO IMPORTANTE -->
        <div style="padding: 1.25rem; background: #ecfdf5; border-left: 4px solid #10b981; border-radius: 8px; margin-bottom: 1rem;">
          <div style="display: flex; align-items: start; gap: 0.75rem;">
            <i class="fas fa-info-circle" style="color: #10b981; font-size: 1.25rem; margin-top: 0.125rem;"></i>
            <div>
              <h4 style="font-weight: 600; color: #047857; margin: 0 0 0.5rem 0;">REGION = GLOBAL</h4>
              <p style="margin: 0; color: #065f46;">If you select <strong>REGION = GLOBAL</strong>, the asset will be visible in <strong>all regions</strong> (USA, LATAM, EUROPA, MENA, ASIA).</p>
            </div>
          </div>
        </div>
      </div>
      
      <!-- PERMISOS DE USUARIOS -->
      <div style="background: white; border-radius: 12px; padding: 2rem; margin-bottom: 1.5rem; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
        <h2 style="font-size: 1.5rem; font-weight: 700; color: var(--gray-900); margin-bottom: 1.5rem; display: flex; align-items: center; gap: 0.75rem;">
          <i class="fas fa-user-shield" style="color: var(--primary-600);"></i>
          User Permissions
        </h2>
        
        <!-- ADVERTENCIA IMPORTANTE -->
        <div style="padding: 1.5rem; background: #fef2f2; border: 2px solid #ef4444; border-radius: 10px;">
          <div style="display: flex; align-items: start; gap: 1rem;">
            <i class="fas fa-exclamation-triangle" style="color: #dc2626; font-size: 2rem;"></i>
            <div>
              <h3 style="font-weight: 700; color: #991b1b; margin: 0 0 0.75rem 0; font-size: 1.125rem;">
                ⚠️ WARNING: CLEAR CACHE AFTER CHANGES
              </h3>
              <p style="margin: 0; color: #7f1d1d; line-height: 1.6;">
                After modifying user permissions (brands_access or regions), it is necessary for the user to 
                <strong>clear the browser cache</strong> and log in again for the changes to take effect correctly.
              </p>
              <div style="margin-top: 1rem; padding: 1rem; background: white; border-radius: 8px;">
                <strong style="color: #991b1b;">How to clear cache:</strong>
                <ul style="margin: 0.5rem 0 0 0; padding-left: 1.5rem; color: #7f1d1d;">
                  <li><strong>Windows/Linux:</strong> Ctrl + Shift + R o Ctrl + F5</li>
                  <li><strong>Mac:</strong> Cmd + Shift + R</li>
                  <li><strong>Alternative:</strong> Open browser in incognito mode</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
      
      <!-- REGLAS DE ACCESO -->
      <div style="background: white; border-radius: 12px; padding: 2rem; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
        <h2 style="font-size: 1.5rem; font-weight: 700; color: var(--gray-900); margin-bottom: 1.5rem; display: flex; align-items: center; gap: 0.75rem;">
          <i class="fas fa-shield-alt" style="color: var(--primary-600);"></i>
          Asset Access Rules
        </h2>
        
        <div style="display: grid; gap: 1rem;">
          <!-- Regla 1 -->
          <div style="padding: 1rem; background: #f9fafb; border-left: 4px solid #3b82f6; border-radius: 8px;">
            <div style="display: flex; align-items: start; gap: 0.75rem;">
              <i class="fas fa-check-circle" style="color: #3b82f6; font-size: 1.25rem; margin-top: 0.125rem;"></i>
              <div>
                <h4 style="font-weight: 600; color: #1e40af; margin: 0 0 0.5rem 0;">Access by BRAND</h4>
                <p style="margin: 0; color: #1e3a8a;">Los usuarios solo ven materiales de <strong>assigned brands</strong> in their profile.</p>
              </div>
            </div>
          </div>
          
          <!-- Regla 2 -->
          <div style="padding: 1rem; background: #f9fafb; border-left: 4px solid #8b5cf6; border-radius: 8px;">
            <div style="display: flex; align-items: start; gap: 0.75rem;">
              <i class="fas fa-check-circle" style="color: #8b5cf6; font-size: 1.25rem; margin-top: 0.125rem;"></i>
              <div>
                <h4 style="font-weight: 600; color: #6d28d9; margin: 0 0 0.5rem 0;">Access by REGION</h4>
                <p style="margin: 0; color: #5b21b6;">Los usuarios solo ven materiales de sus <strong>assigned regions</strong> or with <strong>REGION = GLOBAL</strong>.</p>
              </div>
            </div>
          </div>
          
          <!-- Regla 3 -->
          <div style="padding: 1rem; background: #f9fafb; border-left: 4px solid #f59e0b; border-radius: 8px;">
            <div style="display: flex; align-items: start; gap: 0.75rem;">
              <i class="fas fa-info-circle" style="color: #f59e0b; font-size: 1.25rem; margin-top: 0.125rem;"></i>
              <div>
                <h4 style="font-weight: 600; color: #d97706; margin: 0 0 0.5rem 0;">Role: Admin</h4>
                <p style="margin: 0; color: #b45309;">Users with <strong>role = admin</strong> see <strong>all assets</strong> without restrictions.</p>
              </div>
            </div>
          </div>
          
          <!-- Regla 4 -->
          <div style="padding: 1rem; background: #f9fafb; border-left: 4px solid #ec4899; border-radius: 8px;">
            <div style="display: flex; align-items: start; gap: 0.75rem;">
              <i class="fas fa-info-circle" style="color: #ec4899; font-size: 1.25rem; margin-top: 0.125rem;"></i>
              <div>
                <h4 style="font-weight: 600; color: #db2777; margin: 0 0 0.5rem 0;">Role: Marketing</h4>
                <p style="margin: 0; color: #be185d;">Users with <strong>role = marketing</strong> must respect their <strong>brands_access</strong> and assigned <strong>regions</strong>.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `
}

const renderUsersPage = () => {
  return `
    <div class="page-header">
      <div>
        <h1 class="page-title">Usuarios</h1>
        <p class="page-subtitle">Cuentas, roles y acceso por marca y región.</p>
      </div>
      
      <div class="page-actions" style="display: flex; gap: 0.75rem;">
        <button onclick="syncUsersToMailchimp()" class="btn-secondary" title="Sync all active users to Mailchimp" style="background: #FFE01B; color: #241C15;">
          <i class="fas fa-sync"></i>
          Sincronizar con Mailchimp
        </button>
        <button onclick="exportUsersToExcel()" class="btn-secondary" title="Exportar usuarios a Excel">
          <i class="fas fa-file-excel"></i>
          Exportar a Excel
        </button>
        <button onclick="openUserModal()" class="btn-primary">
          <i class="fas fa-user-plus"></i>
          Nuevo usuario
        </button>
      </div>
    </div>
    
    <div class="table-container" style="overflow-x: auto; width: 100%;">
      <table class="data-table" style="table-layout: fixed; width: 100%; min-width: 900px;">
        <thead>
          <tr>
            <th style="width: 25%;">Usuario</th>
            <th style="width: 12%;">Rol</th>
            <th style="width: 15%;">Región</th>
            <th style="width: 15%;">Distributor</th>
            <th style="width: 10%;">Estado</th>
            <th style="width: 23%; text-align: center;">Acciones</th>
          </tr>
        </thead>
        <tbody>
          ${state.users.map(user => `
            <tr>
              <td style="width: 25%;">
                <div style="display: flex; align-items: center; gap: 0.5rem; overflow: hidden;">
                  <div class="user-avatar-small" style="flex-shrink: 0;">
                    <i class="fas fa-user"></i>
                  </div>
                  <div style="overflow: hidden; min-width: 0;">
                    <div style="font-weight: 600; color: var(--gray-900); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${user.name}</div>
                    <div style="font-size: 0.7rem; color: var(--gray-600); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${user.email}</div>
                  </div>
                </div>
              </td>
              <td style="width: 12%;">
                <span class="badge badge-${user.role}" style="font-size: 0.75rem; padding: 0.25rem 0.5rem;">
                  ${user.role}
                </span>
              </td>
              <td style="width: 15%; color: var(--gray-700); font-size: 0.85rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                ${user.region || 'N/A'}
              </td>
              <td style="width: 15%; color: var(--gray-700); font-size: 0.85rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                ${user.distributor || 'N/A'}
              </td>
              <td style="width: 10%;">
                <span class="badge ${user.active ? 'badge-active' : 'badge-inactive'}" style="font-size: 0.7rem; padding: 0.25rem 0.5rem;">
                  ${user.active ? 'Active' : 'Inactive'}
                </span>
              </td>
              <td style="width: 28%;">
                <div style="display: flex; gap: 0.4rem; justify-content: center; flex-wrap: wrap;">
                  <button
                    onclick='openUserModal(${JSON.stringify(user).replace(/"/g, '&quot;')})'
                    class="icon-btn"
                    title="Editar usuario"
                  >
                    <i class="fas fa-edit"></i>
                  </button>
                  <button
                    onclick="openPasswordModal(${user.id})"
                    class="icon-btn"
                    title="Ver/cambiar contraseña"
                  >
                    <i class="fas fa-key"></i>
                  </button>
                  ${user.active ? `
                  <button
                    onclick="handleDeactivateUser(${user.id})"
                    title="Inactivar usuario (no podrá entrar)"
                    style="background: #fef3c7; color: #92400e; border: 1.5px solid #fcd34d; padding: 0.4rem 0.65rem; border-radius: 6px; cursor: pointer; font-size: 0.75rem; font-weight: 700; display: flex; align-items: center; gap: 0.3rem; white-space: nowrap;"
                  >
                    <i class="fas fa-user-slash"></i> Inactivo
                  </button>
                  ` : `
                  <button
                    onclick="handleActivateUser(${user.id})"
                    title="Reactivar usuario"
                    style="background: #d1fae5; color: #065f46; border: 1.5px solid #6ee7b7; padding: 0.4rem 0.65rem; border-radius: 6px; cursor: pointer; font-size: 0.75rem; font-weight: 700; display: flex; align-items: center; gap: 0.3rem; white-space: nowrap;"
                  >
                    <i class="fas fa-user-check"></i> Activar
                  </button>
                  `}
                  <button
                    onclick="handleDeleteUser(${user.id}, '${(user.name || '').replace(/'/g, "\\'")}')"
                    title="Eliminar permanentemente"
                    style="background: #dc2626; color: white; border: none; padding: 0.4rem 0.65rem; border-radius: 6px; cursor: pointer; font-size: 0.75rem; font-weight: 700; display: flex; align-items: center; gap: 0.3rem; white-space: nowrap;"
                  >
                    <i class="fas fa-trash"></i> Eliminar
                  </button>
                </div>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `
}

const renderUploadModal = () => {
  if (!uploadModal) return ''
  
  return `
    <div class="modal-overlay" onclick="closeUploadModal()">
      <div class="modal-content" onclick="event.stopPropagation()">
        <div class="modal-header">
          <h3 class="modal-title">Subir material</h3>
          <button onclick="closeUploadModal()" class="modal-close">
            <i class="fas fa-times"></i>
          </button>
        </div>
        
        <form onsubmit="handleFileUpload(event)" class="modal-body">
          <div class="form-group">
            <label class="form-label">Archivo *</label>
            <input 
              id="upload-file" 
              type="file" 
              required
              class="form-input"
            />
            <small style="color: #6b7280; font-size: 0.75rem; margin-top: 0.25rem; display: block;">
              <i class="fas fa-info-circle"></i> Tamaño máximo: 2.5 GB. 
              Archivos grandes se subirán automáticamente por partes con barra de progreso.
            </small>
          </div>
          
          <div class="form-group">
            <label class="form-label">Título</label>
            <input 
              id="upload-title" 
              type="text" 
              class="form-input"
              placeholder="Título del material"
            />
          </div>
          
          <div class="form-group">
            <label class="form-label">Descripción</label>
            <textarea 
              id="upload-description" 
              rows="3"
              class="form-input"
              placeholder="Descripción del material"
            ></textarea>
          </div>
          
          <div class="form-row">
            <div class="form-group">
              <label class="form-label">Líneas de producto</label>
              <div style="border:1px solid #d1d5db;border-radius:8px;padding:8px;max-height:160px;overflow-y:auto;background:#fff;">
                ${state.brands.map(brand => `
                  <label style="display:flex;align-items:center;gap:8px;padding:4px 4px;border-radius:4px;cursor:pointer;font-size:0.875rem;">
                    <input type="checkbox" name="upload_brand_checkbox" value="${brand.id}" ${brand.id === 2 ? 'checked' : ''} style="width:16px;height:16px;" />
                    ${brand.display_name}
                  </label>
                `).join('')}
              </div>
            </div>

            <div class="form-group">
              <label class="form-label">Categorías <small style="font-weight:400;color:var(--color-text-secondary)">(una o varias)</small></label>
              <div style="border:1px solid #d1d5db;border-radius:8px;padding:8px;max-height:160px;overflow-y:auto;background:#fff;">
                ${state.materialTypes.map(type => `
                  <label style="display:flex;align-items:center;gap:8px;padding:4px 4px;border-radius:4px;cursor:pointer;font-size:0.875rem;">
                    <input type="checkbox" name="upload_category_checkbox" value="${type.id}" style="width:16px;height:16px;" />
                    ${type.display_name}
                  </label>
                `).join('')}
              </div>
            </div>
          </div>
          
          <div class="form-row">
            <div class="form-group" style="grid-column: 1 / -1;">
              <label class="form-label">Países y visibilidad</label>
              <input type="hidden" id="upload-region" value="" />
              <div id="upload-targeting" class="bc-upload-targeting"></div>
            </div>
            
            <input type="hidden" id="upload-country" value="" />
          </div>
          
          <div class="form-row">
            <div class="form-group">
              <label class="form-label">Regulatory</label>
              <select id="upload-regulatory" class="form-input">
                <option value="GLOBAL">GLOBAL</option>
                <option value="EU">EU</option>
                <option value="NON-EU">NON-EU</option>
              </select>
            </div>
            
            <div class="form-group">
              <label class="form-label">Idioma <span style="color: #9ca3af; font-size: 0.75rem; font-weight: 400;">(Optional)</span></label>
              <select id="upload-language" class="form-input">
                <option value="ESP">Español</option>
                <option value="ENG">English</option>
                <option value="BRA">Português</option>
                <option value="RUS">Русский</option>
              </select>
            </div>
          </div>
          
          <input type="hidden" id="upload-subbrand" value="" />
          
          <div class="modal-footer">
            <button type="button" onclick="closeUploadModal()" class="btn-secondary">
              Cancelar
            </button>
            <button type="submit" class="btn-primary">
              <i class="fas fa-upload"></i>
              Subir
            </button>
          </div>
        </form>
      </div>
    </div>
  `
}

const renderAssetEditModal = () => {
  if (!assetEditModal) return ''
  
  return `
    <div class="modal-overlay" onclick="closeAssetEditModal()">
      <div class="modal-content" onclick="event.stopPropagation()" style="max-width: 800px;">
        <div class="modal-header">
          <h3 class="modal-title">Editar material</h3>
          <button onclick="closeAssetEditModal()" class="modal-close">
            <i class="fas fa-times"></i>
          </button>
        </div>
        
        <form onsubmit="handleAssetUpdate(event)" class="modal-body">
          <div class="form-group">
            <label class="form-label">Original Filename</label>
            <input 
              type="text" 
              value="${assetEditModal.original_filename}"
              disabled
              class="form-input"
              style="background: #f3f4f6; cursor: not-allowed;"
            />
          </div>
          
          <div class="form-group">
            <label class="form-label">Título</label>
            <input 
              id="edit-asset-title" 
              type="text" 
              value="${assetEditModal.title || ''}"
              class="form-input"
              placeholder="Título del material"
            />
          </div>
          
          <div class="form-group">
            <label class="form-label">Descripción</label>
            <textarea 
              id="edit-asset-description" 
              rows="3"
              class="form-input"
              placeholder="Descripción del material"
            >${assetEditModal.description || ''}</textarea>
          </div>
          
          <div class="form-row">
            <div class="form-group">
              <label class="form-label">Líneas de producto</label>
              <div style="border:1px solid #d1d5db;border-radius:8px;padding:8px;max-height:160px;overflow-y:auto;background:#fff;">
                ${state.brands.map(brand => `
                  <label style="display:flex;align-items:center;gap:8px;padding:4px 4px;border-radius:4px;cursor:pointer;font-size:0.875rem;">
                    <input type="checkbox" name="edit_brand_checkbox" value="${brand.id}" ${assetEditModal.brand_ids && assetEditModal.brand_ids.includes(brand.id) ? 'checked' : ''} style="width:16px;height:16px;" />
                    ${brand.display_name}
                  </label>
                `).join('')}
              </div>
            </div>
            
            <div class="form-group">
              <label class="form-label">Categoría</label>
              <select id="edit-asset-material-type" class="form-input">
                <option value="">Sin categoría</option>
                ${state.materialTypes.map(type => `
                  <option value="${type.id}" ${assetEditModal.material_type_id == type.id ? 'selected' : ''}>
                    ${type.display_name}
                  </option>
                `).join('')}
              </select>
            </div>
          </div>
          
          <div class="form-row">
            <div class="form-group">
              <label class="form-label">Región (varias)</label>
              <select id="edit-asset-region" class="form-input" multiple size="6" style="height: auto;">
                <option value="GLOBAL" ${assetEditModal.regions?.includes('GLOBAL') || assetEditModal.region === 'GLOBAL' ? 'selected' : ''}>GLOBAL</option>
                <option value="USA" ${assetEditModal.regions?.includes('USA') || assetEditModal.region === 'USA' ? 'selected' : ''}>USA</option>
                <option value="LATAM" ${assetEditModal.regions?.includes('LATAM') || assetEditModal.region === 'LATAM' ? 'selected' : ''}>LATAM</option>
                <option value="EUROPA" ${assetEditModal.regions?.includes('EUROPA') || assetEditModal.region === 'EUROPA' ? 'selected' : ''}>EUROPA</option>
                <option value="MENA" ${assetEditModal.regions?.includes('MENA') || assetEditModal.region === 'MENA' ? 'selected' : ''}>MENA</option>
                <option value="ASIA" ${assetEditModal.regions?.includes('ASIA') || assetEditModal.region === 'ASIA' ? 'selected' : ''}>ASIA</option>
              </select>
              <small style="color: #6b7280; font-size: 0.75rem; margin-top: 0.25rem; display: block;">Hold Ctrl/Cmd to select multiple</small>
            </div>
            
            <div class="form-group">
              <label class="form-label">País <span style="color: #9ca3af; font-size: 0.75rem; font-weight: 400;">(Optional)</span></label>
              <input
                id="edit-asset-country"
                type="text"
                list="countries-datalist"
                autocomplete="off"
                value="${assetEditModal.country || ''}"
                class="form-input"
                placeholder="Escribe para buscar un país..."
              />
            </div>
          </div>
          
          <div class="form-row">
            <div class="form-group">
              <label class="form-label">Regulatory</label>
              <select id="edit-asset-regulatory" class="form-input">
                <option value="GLOBAL" ${assetEditModal.regulatory === 'GLOBAL' ? 'selected' : ''}>GLOBAL</option>
                <option value="EU" ${assetEditModal.regulatory === 'EU' ? 'selected' : ''}>EU</option>
                <option value="FDA" ${assetEditModal.regulatory === 'FDA' ? 'selected' : ''}>FDA</option>
                <option value="COFEPRIS" ${assetEditModal.regulatory === 'COFEPRIS' ? 'selected' : ''}>COFEPRIS</option>
              </select>
            </div>
            
            <div class="form-group">
              <label class="form-label">Idioma <span style="color: #9ca3af; font-size: 0.75rem; font-weight: 400;">(Optional)</span></label>
              <select id="edit-asset-language" class="form-input">
                <option value="ENG" ${assetEditModal.language === 'ENG' ? 'selected' : ''}>English</option>
                <option value="ESP" ${assetEditModal.language === 'ESP' ? 'selected' : ''}>Spanish</option>
                <option value="FRA" ${assetEditModal.language === 'FRA' ? 'selected' : ''}>French</option>
                <option value="DEU" ${assetEditModal.language === 'DEU' ? 'selected' : ''}>German</option>
                <option value="ITA" ${assetEditModal.language === 'ITA' ? 'selected' : ''}>Italian</option>
                <option value="POR" ${assetEditModal.language === 'POR' ? 'selected' : ''}>Portuguese</option>
              </select>
            </div>
          </div>
          
          <div class="form-group" style="margin-top: 1rem; padding-top: 1rem; border-top: 1px solid #e5e7eb;">
            <div style="display: flex; gap: 0.5rem; font-size: 0.875rem; color: #6b7280;">
              <div style="flex: 1;">
                <strong>Tipo de archivo:</strong> ${assetEditModal.file_type}
              </div>
              <div style="flex: 1;">
                <strong>File Size:</strong> ${formatFileSize(assetEditModal.file_size)}
              </div>
              <div style="flex: 1;">
                <strong>Created:</strong> ${formatDate(assetEditModal.created_at)}
              </div>
            </div>
          </div>
          
          <div class="modal-footer">
            <button type="button" onclick="closeAssetEditModal()" class="btn-secondary">
              Cancelar
            </button>
            <button type="submit" class="btn-primary">
              <i class="fas fa-save"></i>
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  `
}

const renderBulkEditModal = () => {
  if (!bulkEditModalOpen) return ''
  
  return `
    <div class="modal-overlay" onclick="closeBulkEditModal()">
      <div class="modal-content" onclick="event.stopPropagation()" style="max-width: 600px;">
        <div class="modal-header">
          <h3 class="modal-title">
            <i class="fas fa-edit"></i>
            Bulk Edit Assets (${state.selectedAssets.length} selected)
          </h3>
          <button onclick="closeBulkEditModal()" class="modal-close">
            <i class="fas fa-times"></i>
          </button>
        </div>
        
        <form onsubmit="handleBulkEdit(event)">
          <div class="modal-body">
            <div class="form-group">
              <label class="form-label">
                <i class="fas fa-tasks"></i>
                Operation
              </label>
              <select id="bulk-edit-operation" class="form-input" onchange="render()">
                <option value="set_brands">Replace brands (overwrite existing)</option>
                <option value="add_brands">Add brands (keep existing + add new)</option>
                <option value="remove_brands">Quitar líneas (quita las marcadas de los materiales)</option>
              </select>
            </div>
            
            <div class="form-group">
              <label class="form-label">
                <i class="fas fa-tag"></i>
                Select Brands (hold Ctrl/Cmd for multiple)
              </label>
              <select id="bulk-edit-brands" class="form-input" multiple size="8" style="height: auto;">
                ${state.brands.map(brand => `
                  <option value="${brand.id}">
                    ${brand.display_name}
                  </option>
                `).join('')}
              </select>
            </div>
            
            <div style="background: #fef3c7; border: 1px solid #fbbf24; border-radius: 8px; padding: 1rem; margin-top: 1rem;">
              <div style="display: flex; align-items: start; gap: 0.75rem;">
                <i class="fas fa-exclamation-triangle" style="color: #d97706; margin-top: 0.125rem;"></i>
                <div style="font-size: 0.875rem; color: #92400e;">
                  <strong>Warning:</strong> This will update <strong>${state.selectedAssets.length} asset(s)</strong>.
                  <br/>
                  ${$('#bulk-edit-operation')?.value === 'set_brands' ? 
                    'This will <strong>replace all existing brands</strong> with the selected ones.' : 
                    $('#bulk-edit-operation')?.value === 'add_brands' ? 
                    'This will <strong>add the selected brands</strong> to existing ones.' : 
                    'This will <strong>remove the selected brands</strong> from the assets.'
                  }
                </div>
              </div>
            </div>
          </div>
          
          <div class="modal-footer">
            <button type="button" onclick="closeBulkEditModal()" class="btn-secondary">
              Cancelar
            </button>
            <button type="submit" class="btn-primary">
              <i class="fas fa-check"></i>
              Apply Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  `
}

const renderForgotPasswordModal = () => {
  if (!state.showForgotPasswordModal) return ''
  
  return `
    <div class="modal-overlay" onclick="state.showForgotPasswordModal = false; render()">
      <div class="modal-content" onclick="event.stopPropagation()" style="max-width: 500px;">
        <div class="modal-header">
          <h3 class="modal-title">
            <i class="fas fa-key"></i>
            Recuperar Contraseña
          </h3>
          <button onclick="state.showForgotPasswordModal = false; render()" class="modal-close">
            <i class="fas fa-times"></i>
          </button>
        </div>
        
        <form onsubmit="handleForgotPassword(event)">
          <div class="modal-body">
            <p style="color: #6b7280; margin-bottom: 1.5rem; font-size: 0.875rem;">
              Ingresa tu email y recibirás instrucciones para recuperar tu contraseña.
            </p>
            
            <div class="form-group">
              <label class="form-label">
                <i class="fas fa-envelope"></i>
                Email
              </label>
              <input 
                id="forgot-email" 
                type="email" 
                required
                class="form-input"
                placeholder="tu@email.com"
                autocomplete="email"
              />
            </div>
            
            <div style="background: #e0f2fe; border: 1px solid #0284c7; border-radius: 8px; padding: 1rem; margin-top: 1rem;">
              <div style="display: flex; align-items: start; gap: 0.75rem;">
                <i class="fas fa-info-circle" style="color: #0369a1; margin-top: 0.125rem;"></i>
                <div style="font-size: 0.875rem; color: #075985;">
                  Por seguridad, recibirás el mismo mensaje sin importar si el email existe o no.
                </div>
              </div>
            </div>
          </div>
          
          <div class="modal-footer">
            <button type="button" onclick="state.showForgotPasswordModal = false; render()" class="btn-secondary">
              Cancelar
            </button>
            <button type="submit" class="btn-primary">
              <i class="fas fa-paper-plane"></i>
              Enviar Instrucciones
            </button>
          </div>
        </form>
      </div>
    </div>
  `
}

const renderResetPasswordForm = () => {
  if (!state.showResetPasswordForm) return ''
  
  return `
    <div class="login-page">
      <div class="login-container">
        <div class="login-card">
          <div class="login-header">
            <div class="login-logo-placeholder" style="text-align: center; margin-bottom: 1.5rem;">
              <i class="fas fa-key" style="font-size: 4rem; color: #0066cc;"></i>
            </div>
            <h1 class="login-title">Nueva Contraseña</h1>
            <p class="login-subtitle">Ingresa tu nueva contraseña</p>
          </div>
          
          <form onsubmit="handleResetPassword(event)">
            <div class="form-group">
              <label class="form-label">Nueva Contraseña</label>
              <input 
                id="new-password" 
                type="password" 
                required
                minlength="6"
                class="form-input"
                placeholder="••••••••"
                autocomplete="new-password"
              />
              <p style="font-size: 0.75rem; color: #6b7280; margin-top: 0.25rem;">
                Mínimo 6 caracteres
              </p>
            </div>
            
            <div class="form-group">
              <label class="form-label">Confirmar Contraseña</label>
              <input 
                id="confirm-password" 
                type="password" 
                required
                minlength="6"
                class="form-input"
                placeholder="••••••••"
                autocomplete="new-password"
              />
            </div>
            
            <button type="submit" class="btn-login">
              <i class="fas fa-check"></i>
              Actualizar Contraseña
            </button>
          </form>
          
          <div class="login-footer">
            <a href="/" onclick="state.showResetPasswordForm = false; state.resetToken = null; state.currentPage = 'login'; render(); return false;" style="color: #0066cc; text-decoration: none;">
              <i class="fas fa-arrow-left"></i> Volver al login
            </a>
          </div>
        </div>
      </div>
    </div>
  `
}

const renderUserModal = () => {
  if (!userModal) return ''
  
  return `
    <div class="modal-overlay" onclick="closeUserModal()">
      <div class="modal-content" onclick="event.stopPropagation()">
        <div class="modal-header">
          <h3 class="modal-title">
            <i class="fas fa-${userModal.id ? 'user-edit' : 'user-plus'}"></i>
            ${userModal.id ? 'Edit User' : 'Add New User'}
          </h3>
          <button onclick="closeUserModal()" class="modal-close">
            <i class="fas fa-times"></i>
          </button>
        </div>
        
        <form onsubmit="handleUserSubmit(event)">
          <div class="modal-body">
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">
                  <i class="fas fa-envelope"></i>
                  Email <span class="required">*</span>
                </label>
                <input id="user-email" type="email" required value="${userModal.email || ''}" class="form-input" placeholder="user@example.com" />
              </div>
              <div class="form-group">
                <label class="form-label">
                  <i class="fas fa-user"></i>
                  Full Name <span class="required">*</span>
                </label>
                <input id="user-name" type="text" required value="${userModal.name || ''}" class="form-input" placeholder="John Doe" />
            </div>
          </div>
          
          <div class="form-row">
            <div class="form-group">
              <label class="form-label">
                <i class="fas fa-user-tag"></i>
                Rol <span class="required">*</span>
              </label>
              <select id="user-role" required class="form-input">
                <option value="admin" ${userModal.role === 'admin' ? 'selected' : ''}>👑 Administrator</option>
                <option value="marketing" ${userModal.role === 'marketing' ? 'selected' : ''}>📢 Marketing Team</option>
                <option value="distributor" ${userModal.role === 'distributor' ? 'selected' : ''}>🤝 Distributor</option>
                <option value="agency" ${userModal.role === 'agency' ? 'selected' : ''}>🎨 Agency</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">
                <i class="fas fa-language"></i>
                Idioma
              </label>
              <select id="user-language" class="form-input">
                <option value="ESP" ${userModal.language === 'ESP' ? 'selected' : ''}>🇪🇸 Español</option>
                <option value="ENG" ${userModal.language === 'ENG' ? 'selected' : ''}>🇬🇧 English</option>
              </select>
            </div>
          </div>
          
          <div class="form-row">
            <div class="form-group">
              <label class="form-label">
                <i class="fas fa-globe"></i>
                Región <small>(Hold Ctrl/Cmd to select multiple)</small>
              </label>
              <select id="user-region" class="form-input" multiple size="6" style="height: auto;">
                <option value="GLOBAL" ${userModal.regions?.includes('GLOBAL') || userModal.region === 'GLOBAL' ? 'selected' : ''}>GLOBAL</option>
                <option value="USA" ${userModal.regions?.includes('USA') || userModal.region === 'USA' ? 'selected' : ''}>USA</option>
                <option value="LATAM" ${userModal.regions?.includes('LATAM') || userModal.region === 'LATAM' ? 'selected' : ''}>LATAM</option>
                <option value="EUROPA" ${userModal.regions?.includes('EUROPA') || userModal.region === 'EUROPA' ? 'selected' : ''}>EUROPA</option>
                <option value="MENA" ${userModal.regions?.includes('MENA') || userModal.region === 'MENA' ? 'selected' : ''}>MENA</option>
                <option value="ASIA" ${userModal.regions?.includes('ASIA') || userModal.region === 'ASIA' ? 'selected' : ''}>ASIA</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">
                <i class="fas fa-flag"></i>
                País
              </label>
              <input id="user-country" type="text" list="countries-datalist" autocomplete="off" value="${userModal.country || ''}" class="form-input" placeholder="Escribe para buscar un país..." />
            </div>
          </div>
          
          <div class="form-group">
            <label class="form-label">
              <i class="fas fa-building"></i>
              Distributor / Company
            </label>
            <input id="user-distributor" type="text" value="${userModal.distributor || ''}" class="form-input" placeholder="Company name..." />
          </div>
          
          <div class="form-group">
            <label class="form-label">
              <i class="fas fa-th-large"></i>
              Brand Access
              <small>(Select brands this user can access)</small>
            </label>
            <div id="user-brands" class="checkbox-grid">
              ${state.brands.map(brand => `
                <label class="checkbox-label">
                  <input type="checkbox" value="${brand.id}" ${(userModal.brands_access || []).includes(brand.id) ? 'checked' : ''} />
                  <span>
                    <span class="brand-badge" style="background-color: ${brand.color}; width: 12px; height: 12px; display: inline-block; border-radius: 50%; margin-right: 6px;"></span>
                    ${brand.display_name}
                  </span>
                </label>
              `).join('')}
            </div>
          </div>
          
          ${userModal.id ? `
            <div class="form-group">
              <label class="checkbox-label" style="padding: 1rem; background: var(--gray-50); border-radius: 10px;">
                <input id="user-active" type="checkbox" ${userModal.active ? 'checked' : ''} />
                <span>
                  <i class="fas fa-check-circle" style="color: #10b981;"></i>
                  Account is Active
                </span>
              </label>
            </div>
          ` : ''}
          </div>
          
          <div class="modal-footer">
            <button type="button" onclick="closeUserModal()" class="btn-secondary">
              <i class="fas fa-times"></i>
              Cancelar
            </button>
            <button type="submit" class="btn-primary">
              <i class="fas fa-${userModal.id ? 'save' : 'plus'}"></i>
              ${userModal.id ? 'Update User' : 'Create User'}
            </button>
          </div>
        </form>
      </div>
    </div>
  `
}

const renderBrandsPage = () => {
  return `
    <div class="page-header">
      <div>
        <h1 class="page-title">Marcas y líneas</h1>
        <p class="page-subtitle">Líneas de producto disponibles en el catálogo.</p>
      </div>
      
      <div class="page-actions">
        <button onclick="openBrandModal()" class="btn-primary">
          <i class="fas fa-plus"></i>
          Nueva marca
        </button>
      </div>
    </div>
    
    <div class="table-container">
      <table class="data-table">
        <thead>
          <tr>
            <th>Línea</th>
            <th>Nombre visible</th>
            <th>Descripción</th>
            <th>Color</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          ${state.brands.map(brand => `
            <tr>
              <td>
                <div style="display: flex; align-items: center; gap: 0.75rem;">
                  <span class="brand-badge" style="background-color: ${brand.color}; width: 24px; height: 24px; border-radius: 4px;"></span>
                  <span style="font-weight: 600;">${brand.name}</span>
                </div>
              </td>
              <td>${brand.display_name}</td>
              <td style="max-width: 300px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                ${brand.description || 'N/A'}
              </td>
              <td>
                <span style="display: inline-flex; align-items: center; gap: 0.5rem;">
                  <span style="width: 20px; height: 20px; background-color: ${brand.color}; border-radius: 3px; border: 1px solid #ddd;"></span>
                  <code>${brand.color}</code>
                </span>
              </td>
              <td>
                <div style="display: flex; gap: 0.5rem;">
                  <button 
                    onclick="copyBrandLink('${brand.name}')"
                    class="icon-btn"
                    title="Copy brand link"
                  >
                    <i class="fas fa-link"></i>
                  </button>
                  <button 
                    onclick='openBrandModal(${JSON.stringify(brand).replace(/"/g, '&quot;')})'
                    class="icon-btn"
                    title="Editar línea"
                  >
                    <i class="fas fa-edit"></i>
                  </button>
                  <button 
                    onclick="handleDeleteBrand(${brand.id})"
                    class="icon-btn danger"
                    title="Borrar línea"
                  >
                    <i class="fas fa-trash"></i>
                  </button>
                </div>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `
}

const renderCategoriesPage = () => {
  return `
    <div class="page-header">
      <div>
        <h1 class="page-title">Categorías</h1>
        <p class="page-subtitle">Tipos de material con los que se clasifican los archivos.</p>
      </div>
      
      <div class="page-actions">
        <button onclick="openMaterialTypeModal()" class="btn-primary">
          <i class="fas fa-plus"></i>
          Nueva categoría
        </button>
      </div>
    </div>
    
    <div class="table-container">
      <table class="data-table">
        <thead>
          <tr>
            <th>Icono</th>
            <th>Nombre (EN)</th>
            <th>Nombre (ES)</th>
            <th>Descripción</th>
            <th>Orden</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          ${state.materialTypes.map(type => `
            <tr>
              <td>
                <i class="fas ${type.icon}" style="font-size: 1.25rem; color: #0066cc;"></i>
              </td>
              <td style="font-weight: 600;">${type.display_name || type.name}</td>
              <td>${type.display_name_es || type.display_name || type.name}</td>
              <td style="max-width: 300px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                ${type.description || 'N/A'}
              </td>
              <td>${type.sort_order || 999}</td>
              <td>
                <div style="display: flex; gap: 0.5rem;">
                  <button 
                    onclick='openMaterialTypeModal(${JSON.stringify(type).replace(/"/g, '&quot;')})'
                    class="icon-btn"
                    title="Editar categoría"
                  >
                    <i class="fas fa-edit"></i>
                  </button>
                  <button 
                    onclick="handleDeleteMaterialType(${type.id})"
                    class="icon-btn danger"
                    title="Borrar categoría"
                  >
                    <i class="fas fa-trash"></i>
                  </button>
                </div>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `
}

const renderBrandModal = () => {
  if (!brandModal) return ''
  
  return `
    <div class="modal-overlay" onclick="closeBrandModal()">
      <div class="modal-content" onclick="event.stopPropagation()">
        <div class="modal-header">
          <h3 class="modal-title">
            <i class="fas fa-${brandModal.id ? 'edit' : 'plus-circle'}"></i>
            ${brandModal.id ? 'Editar línea' : 'Nueva línea'}
          </h3>
          <button onclick="closeBrandModal()" class="modal-close">
            <i class="fas fa-times"></i>
          </button>
        </div>
        
        <form onsubmit="handleBrandSubmit(event)">
          <div class="modal-body">
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">
                  <i class="fas fa-tag"></i>
                  Identificador interno <span class="required">*</span>
                  <small>Identificador único (minúsculas, sin espacios)</small>
                </label>
                <input 
                  id="brand-name" 
                  type="text" 
                  required 
                  value="${brandModal.name || ''}" 
                  class="form-input" 
                  placeholder="pbserum"
                  pattern="[a-z0-9_-]+"
                  title="Lowercase letters, numbers, underscore and hyphen only"
                />
              </div>
              
              <div class="form-group">
                <label class="form-label">
                  <i class="fas fa-heading"></i>
                  Nombre visible <span class="required">*</span>
                  <small>Nombre que verán los distribuidores</small>
                </label>
                <input 
                  id="brand-display-name" 
                  type="text" 
                  required 
                  value="${brandModal.display_name || ''}" 
                  class="form-input" 
                  placeholder="pbserum"
                />
              </div>
            </div>
            
            <div class="form-group">
              <label class="form-label">
                <i class="fas fa-align-left"></i>
                Descripción
                <small>Breve, se muestra en el panel</small>
              </label>
              <textarea 
                id="brand-description" 
                rows="3" 
                class="form-textarea" 
                placeholder="Descripción de la línea…"
              >${brandModal.description || ''}</textarea>
            </div>
            
            <div class="form-group">
              <label class="form-label">
                <i class="fas fa-image"></i>
                Logo (URL)
                <small>Opcional: enlace a una imagen del logo</small>
              </label>
              <input 
                id="brand-logo-url" 
                type="url" 
                value="${brandModal.logo_url || ''}" 
                class="form-input" 
                placeholder="https://example.com/logo.png"
              />
            </div>
            
            <div class="form-group">
              <label class="form-label">
                <i class="fas fa-palette"></i>
                Color
                <small>Color principal de la línea</small>
              </label>
              <div class="color-picker-group">
                <div class="color-picker-preview">
                  <input 
                    id="brand-color" 
                    type="color" 
                    value="${brandModal.color || '#0ea5e9'}"
                    onchange="document.getElementById('brand-color-hex').value = this.value"
                  />
                </div>
                <input 
                  id="brand-color-hex"
                  type="text" 
                  value="${brandModal.color || '#0ea5e9'}" 
                  readonly 
                  class="color-hex-display"
                />
              </div>
            </div>
          </div>
          
          <div class="modal-footer">
            <button type="button" onclick="closeBrandModal()" class="btn-secondary">
              <i class="fas fa-times"></i>
              Cancelar
            </button>
            <button type="submit" class="btn-primary">
              <i class="fas fa-${brandModal.id ? 'save' : 'plus'}"></i>
              ${brandModal.id ? 'Guardar' : 'Crear línea'}
            </button>
          </div>
        </form>
      </div>
    </div>
  `
}

const renderMaterialTypeModal = () => {
  if (!materialTypeModal) return ''
  
  return `
    <div class="modal-overlay" onclick="closeMaterialTypeModal()">
      <div class="modal-content" onclick="event.stopPropagation()">
        <div class="modal-header">
          <h3 class="modal-title">${materialTypeModal.id ? 'Editar categoría' : 'Nueva categoría'}</h3>
          <button onclick="closeMaterialTypeModal()" class="modal-close">
            <i class="fas fa-times"></i>
          </button>
        </div>
        
        <form onsubmit="handleMaterialTypeSubmit(event)" class="modal-body">
          <div class="form-group">
            <label class="form-label">Identificador interno *</label>
            <input id="material-type-name" type="text" required value="${materialTypeModal.name || ''}" class="form-input" placeholder="brand_books" />
          </div>
          
          <div class="form-row">
            <div class="form-group">
              <label class="form-label">Nombre en inglés *</label>
              <input id="material-type-display-en" type="text" required value="${materialTypeModal.display_name_en || materialTypeModal.display_name || ''}" class="form-input" placeholder="Guías de marca" />
            </div>
            
            <div class="form-group">
              <label class="form-label">Nombre en español</label>
              <input id="material-type-display-es" type="text" value="${materialTypeModal.display_name_es || materialTypeModal.display_name || ''}" class="form-input" placeholder="Guías de Marca" />
            </div>
          </div>
          
          <div class="form-group">
            <label class="form-label">Descripción</label>
            <textarea id="material-type-description" rows="3" class="form-input" placeholder="Descripción de la categoría">${materialTypeModal.description || ''}</textarea>
          </div>
          
          <div class="form-row">
            <div class="form-group">
              <label class="form-label">Icono (Font Awesome) *</label>
              <input id="material-type-icon" type="text" required value="${materialTypeModal.icon || 'fa-file'}" class="form-input" placeholder="fa-file-pdf" />
              <small style="color: var(--gray-600); font-size: 0.75rem;">
                <i class="fas ${materialTypeModal.icon || 'fa-file'}"></i> Vista previa
                | <a href="https://fontawesome.com/icons" target="_blank">Ver iconos</a>
              </small>
            </div>
            
            <div class="form-group">
              <label class="form-label">Orden</label>
              <input id="material-type-sort-order" type="number" value="${materialTypeModal.sort_order || 999}" class="form-input" min="0" />
            </div>
          </div>
          
          <div class="modal-footer">
            <button type="button" onclick="closeMaterialTypeModal()" class="btn-secondary">Cancelar</button>
            <button type="submit" class="btn-primary">
              <i class="fas fa-save"></i>
              ${materialTypeModal.id ? 'Guardar' : 'Crear categoría'}
            </button>
          </div>
        </form>
      </div>
    </div>
  `
}

const renderPasswordModal = () => {
  if (!passwordModal) return ''
  const generated = passwordModal.generated
  
  return `
    <div class="modal-overlay" onclick="closePasswordModal()">
      <div class="modal-content" onclick="event.stopPropagation()" style="max-width: 420px;">
        <div class="modal-header">
          <h3 class="modal-title">Contraseña${passwordModal.userName ? ' · ' + adEscape(passwordModal.userName) : ''}</h3>
          <button onclick="closePasswordModal()" class="modal-close" aria-label="Cerrar">
            <i class="fas fa-times"></i>
          </button>
        </div>
        
        <form onsubmit="handlePasswordChange(event)" class="modal-body">
          <p style="margin: 0 0 1rem; color: var(--gray-600, #555); font-size: 0.875rem; line-height: 1.5;">
            <i class="fas fa-lock" aria-hidden="true"></i>
            Las contraseñas se guardan cifradas y no se pueden ver. Puedes poner una nueva o generar una.
          </p>
          ${generated ? `
            <div class="form-group">
              <label class="form-label">Nueva contraseña generada (solo se muestra ahora)</label>
              <div style="display:flex; gap:.5rem; align-items:center;">
                <code style="flex:1; padding: 0.75rem; background: #f4f6f8; border-radius: 8px; font-size: 0.95rem; user-select: all;">${adEscape(generated)}</code>
                <button type="button" class="btn-secondary" onclick="copyGeneratedPassword()"><i class="fas fa-copy"></i> Copiar</button>
              </div>
            </div>
          ` : ''}
          
          <div class="form-group">
            <label class="form-label" for="new-password">Poner una contraseña concreta</label>
            <input 
              id="new-password" 
              type="text" 
              required
              minlength="6"
              autocomplete="new-password"
              class="form-input"
              placeholder="Mínimo 6 caracteres, sin espacios"
            />
          </div>
          
          <div class="modal-footer">
            <button type="button" onclick="handleGeneratePassword()" class="btn-secondary">
              <i class="fas fa-dice"></i>
              Generar una
            </button>
            <button type="submit" class="btn-primary">
              <i class="fas fa-save"></i>
              Guardar
            </button>
          </div>
        </form>
      </div>
    </div>
  `
}

const renderUserActivityDetails = () => {
  const { userDetailHistory, selectedUserId, selectedPeriod } = state.analyticsData
  const selectedUser = state.analyticsData.usersHistory.find(u => u.user_id === parseInt(selectedUserId))
  
  if (!selectedUser) {
    return `<div style="text-align: center; padding: 4rem 2rem;">
      <p style="color: #718096;">Usuario no encontrado</p>
    </div>`
  }
  
  // Group events by date
  const eventsByDate = {}
  userDetailHistory.forEach(event => {
    const date = event.timestamp ? event.timestamp.split(' ')[0] : 'Unknown'
    if (!eventsByDate[date]) {
      eventsByDate[date] = []
    }
    eventsByDate[date].push(event)
  })
  
  const sortedDates = Object.keys(eventsByDate).sort().reverse()
  
  return `
    <div class="page-header" style="margin-bottom: 2rem;">
      <div>
        <button onclick="backToAnalyticsOverview()" class="btn-secondary" style="margin-bottom: 1rem;">
          <i class="fas fa-arrow-left"></i> Back to Overview
        </button>
        <h1 class="page-title" style="margin-top: 0;">
          <i class="fas fa-user-clock"></i>
          Activity History
        </h1>
        <div style="margin-top: 0.5rem;">
          <div style="font-size: 1.25rem; font-weight: 600; color: var(--gray-900);">${selectedUser.user_name || 'Unknown'}</div>
          <div style="font-size: 0.95rem; color: var(--gray-600);">${selectedUser.user_email || 'N/A'}</div>
          <span style="display: inline-block; margin-top: 0.5rem; padding: 0.25rem 0.75rem; background: var(--gray-100); border-radius: 12px; font-size: 0.875rem;">
            ${selectedUser.user_role || 'N/A'}
          </span>
        </div>
      </div>
    </div>
    
    <!-- Summary Cards -->
    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 1rem; margin-bottom: 2rem;">
      <div style="background: white; padding: 1.5rem; border-radius: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); border-left: 4px solid #667eea;">
        <div style="font-size: 0.875rem; color: var(--gray-600); margin-bottom: 0.5rem;">Eventos</div>
        <div style="font-size: 2rem; font-weight: 700; color: var(--gray-900);">${userDetailHistory.length}</div>
      </div>
      <div style="background: white; padding: 1.5rem; border-radius: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); border-left: 4px solid #667eea;">
        <div style="font-size: 0.875rem; color: var(--gray-600); margin-bottom: 0.5rem;">Vistas</div>
        <div style="font-size: 2rem; font-weight: 700; color: var(--gray-900);">${selectedUser.views || 0}</div>
      </div>
      <div style="background: white; padding: 1.5rem; border-radius: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); border-left: 4px solid #f5576c;">
        <div style="font-size: 0.875rem; color: var(--gray-600); margin-bottom: 0.5rem;">Descargas</div>
        <div style="font-size: 2rem; font-weight: 700; color: var(--gray-900);">${selectedUser.downloads || 0}</div>
      </div>
      <div style="background: white; padding: 1.5rem; border-radius: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); border-left: 4px solid #43e97b;">
        <div style="font-size: 0.875rem; color: var(--gray-600); margin-bottom: 0.5rem;">Último login</div>
        <div style="font-size: 1rem; font-weight: 600; color: var(--gray-900);">${selectedUser.last_login ? formatDate(selectedUser.last_login) : 'Nunca'}</div>
      </div>
      <div style="background: white; padding: 1.5rem; border-radius: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); border-left: 4px solid #f59e0b;">
        <div style="font-size: 0.875rem; color: var(--gray-600); margin-bottom: 0.5rem;">Últ. descarga/vista</div>
        <div style="font-size: 1rem; font-weight: 600; color: var(--gray-900);">${selectedUser.last_event_activity ? formatDate(selectedUser.last_event_activity) : 'Sin actividad'}</div>
      </div>
    </div>
    
    <!-- Activity Timeline -->
    <div style="background: white; border-radius: 12px; padding: 2rem; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
      <h2 style="font-size: 1.25rem; font-weight: 600; margin-bottom: 1.5rem; color: #1a202c;">
        <i class="fas fa-history"></i>
        Activity Timeline (Last ${selectedPeriod} days)
      </h2>
      
      ${userDetailHistory.length === 0 ? `
        <p style="text-align: center; color: #718096; padding: 2rem;">Sin actividad en este periodo</p>
      ` : `
        <div style="position: relative;">
          ${sortedDates.map(date => {
            const events = eventsByDate[date]
            return `
              <div style="margin-bottom: 2rem; padding-bottom: 2rem; border-bottom: 1px solid #e2e8f0;">
                <h3 style="font-size: 1rem; font-weight: 600; color: var(--gray-700); margin-bottom: 1rem; display: flex; align-items: center; gap: 0.5rem;">
                  <i class="fas fa-calendar-day" style="color: var(--primary-500);"></i>
                  ${formatDate(date)}
                  <span style="font-size: 0.875rem; font-weight: normal; color: var(--gray-500);">(${events.length} events)</span>
                </h3>
                
                <div style="margin-left: 2rem; border-left: 2px solid #e2e8f0; padding-left: 1.5rem;">
                  ${events.map(event => {
                    const time = event.timestamp ? event.timestamp.split(' ')[1] : 'Unknown time'
                    const isView = event.event_type === 'view'
                    const isDownload = event.event_type === 'download'
                    
                    const icon = isView ? '<i class="fas fa-eye"></i>' : '<i class="fas fa-download"></i>'
                    const iconColor = isView ? '#667eea' : '#f5576c'
                    const iconBg = isView ? '#eef2ff' : '#fef2f2'
                    const eventLabel = isView ? 'Viewed' : 'Downloaded'
                    
                    return `
                      <div style="margin-bottom: 1rem; padding: 1rem; background: ${iconBg}; border-radius: 8px; position: relative;">
                        <div style="display: flex; align-items: start; gap: 1rem;">
                          <div style="width: 40px; height: 40px; background: white; border: 2px solid ${iconColor}; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: ${iconColor}; flex-shrink: 0;">
                            ${icon}
                          </div>
                          <div style="flex: 1;">
                            <div style="display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.25rem;">
                              <span style="font-weight: 600; color: ${iconColor};">${eventLabel}</span>
                              <span style="font-size: 0.875rem; color: var(--gray-500);">${time}</span>
                            </div>
                            <div style="font-size: 0.95rem; color: var(--gray-900); font-weight: 500; margin-bottom: 0.5rem;">
                              ${event.asset_title || 'Unknown Asset'}
                            </div>
                            ${event.brand_name || event.material_type ? `
                              <div style="display: flex; gap: 0.5rem; flex-wrap: wrap; margin-top: 0.5rem;">
                                ${event.brand_name ? `
                                  <span style="padding: 0.25rem 0.5rem; background: white; border-radius: 6px; font-size: 0.8rem; color: var(--gray-600);">
                                    <i class="fas fa-tag"></i> ${event.brand_name}
                                  </span>
                                ` : ''}
                                ${event.material_type ? `
                                  <span style="padding: 0.25rem 0.5rem; background: white; border-radius: 6px; font-size: 0.8rem; color: var(--gray-600);">
                                    <i class="fas fa-folder"></i> ${event.material_type}
                                  </span>
                                ` : ''}
                              </div>
                            ` : ''}
                          </div>
                        </div>
                      </div>
                    `
                  }).join('')}
                </div>
              </div>
            `
          }).join('')}
        </div>
      `}
    </div>
  `
}

const renderAssetDownloadsModal = () => {
  const { open, loading, assetTitle, events } = state.reportsData.assetDownloads
  if (!open) return ''

  return `
    <div class="modal-overlay" onclick="closeAssetDownloadsModal()">
      <div class="modal-content" onclick="event.stopPropagation()" style="max-width: 720px; max-height: 85vh; display: flex; flex-direction: column;">
        <div class="modal-header">
          <h3 class="modal-title">
            <i class="fas fa-user-clock"></i>
            Descargas de "${assetTitle}"
          </h3>
          <button onclick="closeAssetDownloadsModal()" class="modal-close">
            <i class="fas fa-times"></i>
          </button>
        </div>

        <div class="modal-body" style="overflow-y: auto;">
          ${loading ? `
            <div style="text-align: center; padding: 3rem;">
              <i class="fas fa-spinner fa-spin" style="font-size: 2rem; color: #667eea;"></i>
            </div>
          ` : events.length === 0 ? `
            <p style="text-align: center; color: #718096; padding: 2rem;">Sin descargas registradas en este periodo</p>
          ` : `
            <div style="overflow-x: auto;">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Usuario</th>
                    <th>Email</th>
                    <th>Rol</th>
                    <th>IP</th>
                  </tr>
                </thead>
                <tbody>
                  ${events.map(e => `
                    <tr>
                      <td style="white-space: nowrap; font-size: 0.85rem; color: #718096;">${e.timestamp || ''}</td>
                      <td>${e.user_name || 'Desconocido'}</td>
                      <td>${e.user_email || ''}</td>
                      <td><span style="padding: 0.15rem 0.5rem; background: #f1f5f9; border-radius: 10px; font-size: 0.75rem;">${e.user_role || ''}</span></td>
                      <td style="font-family: monospace; font-size: 0.85rem;">${e.ip_address || ''}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      </div>
    </div>
  `
}

const renderReportsPage = () => {
  const rd = state.reportsData
  const { data, loading, filters, selected } = rd
  const kpis = data?.kpis || {}

  const regionOptions = filters.regions.map(r =>
    `<option value="${r}" ${selected.region === r ? 'selected' : ''}>${r}</option>`
  ).join('')
  const countryOptions = filters.countries.map(cn =>
    `<option value="${cn}" ${selected.country === cn ? 'selected' : ''}>${cn}</option>`
  ).join('')
  const brandOptions = filters.brands.map(b =>
    `<option value="${b.id}" ${String(selected.brand_id) === String(b.id) ? 'selected' : ''}>${b.display_name}</option>`
  ).join('')

  const inputStyle = 'padding: 0.6rem 0.75rem; border: 1px solid #cbd5e0; border-radius: 8px; background: white; min-width: 150px;'

  const kpiCard = (grad, icon, label, value) => `
    <div style="background: linear-gradient(135deg, ${grad}); color: white; padding: 1.5rem; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.1);">
      <div style="display: flex; align-items: center; gap: 1rem;">
        <i class="fas ${icon}" style="font-size: 2rem; opacity: 0.9;"></i>
        <div>
          <div style="font-size: 0.875rem; opacity: 0.9;">${label}</div>
          <div style="font-size: 2rem; font-weight: 700;">${value || 0}</div>
        </div>
      </div>
    </div>`

  const byAsset = data?.byAsset || []

  return `
    <div class="page-header">
      <div>
        <h1 class="page-title">
          <i class="fas fa-chart-pie"></i>
          Informes
        </h1>
        <p class="page-subtitle">KPIs, gráficas y exportación de datos por Región, País y Marca</p>
      </div>
      <div class="page-actions">
        <button onclick="exportReportsExcel()" class="btn-primary" style="display: inline-flex; align-items: center; gap: 0.5rem;">
          <i class="fas fa-file-excel"></i>
          Descargar Excel
        </button>
      </div>
    </div>

    <!-- Filters -->
    <div style="background: white; border-radius: 12px; padding: 1.25rem 1.5rem; margin-bottom: 1.5rem; box-shadow: 0 1px 3px rgba(0,0,0,0.1); display: flex; flex-wrap: wrap; gap: 1rem; align-items: flex-end;">
      <div>
        <label style="display: block; font-size: 0.8rem; font-weight: 600; color: #4a5568; margin-bottom: 0.35rem;">Periodo</label>
        <select onchange="updateReportFilter('days', this.value)" style="${inputStyle}">
          <option value="7" ${selected.days === '7' ? 'selected' : ''}>Últimos 7 días</option>
          <option value="30" ${selected.days === '30' ? 'selected' : ''}>Últimos 30 días</option>
          <option value="90" ${selected.days === '90' ? 'selected' : ''}>Últimos 90 días</option>
          <option value="365" ${selected.days === '365' ? 'selected' : ''}>Últimos 12 meses</option>
          <option value="all" ${selected.days === 'all' ? 'selected' : ''}>Todo</option>
        </select>
      </div>
      <div>
        <label style="display: block; font-size: 0.8rem; font-weight: 600; color: #4a5568; margin-bottom: 0.35rem;">Región</label>
        <select onchange="updateReportFilter('region', this.value)" style="${inputStyle}">
          <option value="">Todas las regiones</option>
          ${regionOptions}
        </select>
      </div>
      <div>
        <label style="display: block; font-size: 0.8rem; font-weight: 600; color: #4a5568; margin-bottom: 0.35rem;">País</label>
        <select onchange="updateReportFilter('country', this.value)" style="${inputStyle}">
          <option value="">Todos los países</option>
          ${countryOptions}
        </select>
      </div>
      <div>
        <label style="display: block; font-size: 0.8rem; font-weight: 600; color: #4a5568; margin-bottom: 0.35rem;">Marca</label>
        <select onchange="updateReportFilter('brand_id', this.value)" style="${inputStyle}">
          <option value="">Todas las marcas</option>
          ${brandOptions}
        </select>
      </div>
      ${(selected.region || selected.country || selected.brand_id) ? `
        <button onclick="updateReportFilter('region',''); state.reportsData.selected.country=''; state.reportsData.selected.brand_id=''; loadReports();" class="btn-secondary" style="padding: 0.6rem 1rem;">
          <i class="fas fa-times"></i> Limpiar filtros
        </button>
      ` : ''}
    </div>

    ${loading ? `
      <div style="text-align: center; padding: 4rem 2rem;">
        <i class="fas fa-spinner fa-spin" style="font-size: 3rem; color: #667eea; margin-bottom: 1rem;"></i>
        <p style="color: #718096; font-size: 1.1rem;">Cargando informe...</p>
      </div>
    ` : `
      <!-- KPI cards -->
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 1.25rem; margin-bottom: 1.5rem;">
        ${kpiCard('#667eea 0%, #764ba2 100%', 'fa-eye', 'Visualizaciones', kpis.total_views)}
        ${kpiCard('#f093fb 0%, #f5576c 100%', 'fa-download', 'Descargas', kpis.total_downloads)}
        ${kpiCard('#4facfe 0%, #00f2fe 100%', 'fa-users', 'Usuarios únicos', kpis.unique_users)}
        ${kpiCard('#43e97b 0%, #38f9d7 100%', 'fa-images', 'Activos accedidos', kpis.assets_accessed)}
      </div>

      <!-- Charts row 1 -->
      <div style="display: grid; grid-template-columns: 2fr 1fr; gap: 1.25rem; margin-bottom: 1.25rem;">
        <div style="background: white; border-radius: 12px; padding: 1.25rem; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
          <h3 style="font-size: 1rem; font-weight: 600; margin-bottom: 1rem; color: #1a202c;">Evolución en el tiempo</h3>
          <div style="height: 280px;"><canvas id="chart-timeline"></canvas></div>
        </div>
        <div style="background: white; border-radius: 12px; padding: 1.25rem; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
          <h3 style="font-size: 1rem; font-weight: 600; margin-bottom: 1rem; color: #1a202c;">Descargas por Región</h3>
          <div style="height: 280px;"><canvas id="chart-region"></canvas></div>
        </div>
      </div>

      <!-- Charts row 2 -->
      <div style="background: white; border-radius: 12px; padding: 1.25rem; margin-bottom: 1.25rem; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
        <h3 style="font-size: 1rem; font-weight: 600; margin-bottom: 1rem; color: #1a202c;">Por Marca</h3>
        <div style="height: 320px;"><canvas id="chart-brand"></canvas></div>
      </div>

      <!-- Charts row 3: full-width so every country gets enough vertical room
           to show a bar — a fixed short height compresses long lists until
           the middle entries are visually invisible. -->
      <div style="background: white; border-radius: 12px; padding: 1.25rem; margin-bottom: 1.5rem; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
        <h3 style="font-size: 1rem; font-weight: 600; margin-bottom: 1rem; color: #1a202c;">Descargas por País</h3>
        <div style="height: ${Math.max(320, (data?.byCountry?.length || 0) * 32 + 60)}px;"><canvas id="chart-country"></canvas></div>
      </div>

      <!-- Per-asset table -->
      <div style="background: white; border-radius: 12px; padding: 1.5rem; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem;">
          <h2 style="font-size: 1.25rem; font-weight: 600; color: #1a202c;">
            <i class="fas fa-list" style="color: #667eea;"></i>
            Descargas por Activo
          </h2>
          <button onclick="exportReportsExcel()" class="btn-secondary" style="display: inline-flex; align-items: center; gap: 0.5rem;">
            <i class="fas fa-file-excel"></i> Exportar
          </button>
        </div>
        ${byAsset.length === 0 ? `
          <p style="text-align: center; color: #718096; padding: 2rem;">No hay datos para los filtros seleccionados</p>
        ` : `
          <div style="overflow-x: auto;">
            <table class="data-table">
              <thead>
                <tr>
                  <th style="width: 50px;">#</th>
                  <th>Activo</th>
                  <th>Marca</th>
                  <th style="text-align: center; width: 130px;"><i class="fas fa-eye"></i> Visualizaciones</th>
                  <th style="text-align: center; width: 110px;"><i class="fas fa-download"></i> Descargas</th>
                  <th style="text-align: center; width: 100px;">Detalle</th>
                </tr>
              </thead>
              <tbody>
                ${byAsset.map((a, i) => `
                  <tr>
                    <td style="font-weight: 600; color: #718096;">${i + 1}</td>
                    <td>
                      <a href="/asset/${a.asset_id}" target="_blank" style="color: #002f57; text-decoration: none;">
                        ${a.asset_title || 'Sin título'}
                      </a>
                    </td>
                    <td><span class="brand-badge" style="background-color: #002f57;">${a.brand_name || 'N/A'}</span></td>
                    <td style="text-align: center; font-weight: 600;">${a.views || 0}</td>
                    <td style="text-align: center; font-weight: 600; color: #f5576c;">${a.downloads || 0}</td>
                    <td style="text-align: center;">
                      ${a.downloads > 0 ? `
                        <button onclick="viewAssetDownloads(${a.asset_id}, '${(a.asset_title || 'Sin título').replace(/'/g, "\\'")}')" class="btn-secondary" style="padding: 0.35rem 0.7rem; font-size: 0.8rem;" title="Ver quién ha descargado este activo">
                          <i class="fas fa-user-clock"></i>
                        </button>
                      ` : '—'}
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `}
  `
}

const renderAnalyticsPage = () => {
  const { stats, topAssets, usersHistory, brandActivity, timeline, allAssets = [], selectedPeriod, activeTab } = state.analyticsData
  
  // If showing user details, render that view instead
  if (activeTab === 'user-details') {
    return renderUserActivityDetails()
  }
  
  return `
    <div class="page-header">
      <div>
        <h1 class="page-title">
          <i class="fas fa-chart-line"></i>
          Actividad
        </h1>
        <p class="page-subtitle">Visualizaciones y descargas de materiales.</p>
      </div>
      
      <div class="page-actions">
        <select 
          onchange="changeAnalyticsPeriod(parseInt(this.value))" 
          class="btn-secondary"
          style="padding: 0.75rem 1rem; border: 1px solid #cbd5e0; border-radius: 8px; background: white;"
        >
          <option value="7" ${selectedPeriod === 7 ? 'selected' : ''}>Últimos 7 días</option>
          <option value="30" ${selectedPeriod === 30 ? 'selected' : ''}>Últimos 30 días</option>
          <option value="90" ${selectedPeriod === 90 ? 'selected' : ''}>Últimos 90 días</option>
          <option value="365" ${selectedPeriod === 365 ? 'selected' : ''}>Últimos 12 meses</option>
        </select>
      </div>
    </div>
    
    ${!stats ? `
      <div style="text-align: center; padding: 4rem 2rem;">
        <i class="fas fa-chart-line" style="font-size: 4rem; color: #cbd5e0; margin-bottom: 1rem;"></i>
        <p style="color: #718096; font-size: 1.1rem; margin-bottom: 2rem;">Cargando la actividad…</p>
      </div>
    ` : `
      <!-- Stats Cards -->
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 1.5rem; margin-bottom: 2rem;">
        <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 1.5rem; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.1);">
          <div style="display: flex; align-items: center; gap: 1rem; margin-bottom: 0.5rem;">
            <i class="fas fa-eye" style="font-size: 2rem; opacity: 0.9;"></i>
            <div>
              <div style="font-size: 0.875rem; opacity: 0.9;">Visualizaciones</div>
              <div style="font-size: 2rem; font-weight: 700;">${stats.total_views || 0}</div>
            </div>
          </div>
        </div>
        
        <div style="background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%); color: white; padding: 1.5rem; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.1);">
          <div style="display: flex; align-items: center; gap: 1rem; margin-bottom: 0.5rem;">
            <i class="fas fa-download" style="font-size: 2rem; opacity: 0.9;"></i>
            <div>
              <div style="font-size: 0.875rem; opacity: 0.9;">Descargas</div>
              <div style="font-size: 2rem; font-weight: 700;">${stats.total_downloads || 0}</div>
            </div>
          </div>
        </div>
        
        <div style="background: linear-gradient(135deg, #4facfe 0%, #00f2fe 100%); color: white; padding: 1.5rem; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.1);">
          <div style="display: flex; align-items: center; gap: 1rem; margin-bottom: 0.5rem;">
            <i class="fas fa-users" style="font-size: 2rem; opacity: 0.9;"></i>
            <div>
              <div style="font-size: 0.875rem; opacity: 0.9;">Usuarios únicos</div>
              <div style="font-size: 2rem; font-weight: 700;">${stats.unique_users || 0}</div>
            </div>
          </div>
        </div>
        
        <div style="background: linear-gradient(135deg, #43e97b 0%, #38f9d7 100%); color: white; padding: 1.5rem; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.1);">
          <div style="display: flex; align-items: center; gap: 1rem; margin-bottom: 0.5rem;">
            <i class="fas fa-images" style="font-size: 2rem; opacity: 0.9;"></i>
            <div>
              <div style="font-size: 0.875rem; opacity: 0.9;">Materiales con actividad</div>
              <div style="font-size: 2rem; font-weight: 700;">${stats.assets_accessed || 0}</div>
            </div>
          </div>
        </div>
      </div>
      
      <!-- Top Assets Table -->
      <div style="background: white; border-radius: 12px; padding: 1.5rem; margin-bottom: 2rem; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
        <h2 style="font-size: 1.25rem; font-weight: 600; margin-bottom: 1rem; color: #1a202c;">
          <i class="fas fa-trophy" style="color: #f59e0b;"></i>
          Los 10 materiales más vistos
        </h2>
        ${topAssets.length === 0 ? `
          <p style="text-align: center; color: #718096; padding: 2rem;">Sin datos</p>
        ` : `
          <div style="overflow-x: auto;">
            <table class="data-table">
              <thead>
                <tr>
                  <th style="width: 50px;">#</th>
                  <th>Material</th>
                  <th>Línea</th>
                  <th style="width: 120px; text-align: center;">
                    <i class="fas fa-eye"></i> Vistas
                  </th>
                  <th style="width: 120px; text-align: center;">
                    <i class="fas fa-download"></i> Descargas
                  </th>
                </tr>
              </thead>
              <tbody>
                ${topAssets.map((asset, index) => `
                  <tr>
                    <td style="font-weight: 600; color: #718096;">${index + 1}</td>
                    <td>
                      <a href="/asset/${asset.asset_id}" target="_blank" style="color: #002f57; text-decoration: none; hover: text-decoration: underline;">
                        ${asset.asset_title || 'Untitled'}
                      </a>
                    </td>
                    <td>
                      <span class="brand-badge" style="background-color: #002f57;">
                        ${asset.brand_name || 'N/A'}
                      </span>
                    </td>
                    <td style="text-align: center; font-weight: 600;">${asset.views || 0}</td>
                    <td style="text-align: center; font-weight: 600;">${asset.downloads || 0}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
      
      <!-- User Activity Details Table -->
      <div style="background: white; border-radius: 12px; padding: 1.5rem; margin-bottom: 2rem; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem;">
          <h2 style="font-size: 1.25rem; font-weight: 600; color: #1a202c; margin: 0;">
            <i class="fas fa-user-clock"></i>
            User Activity
          </h2>
          <span style="font-size: 0.875rem; color: #718096;">
            Click on a user to see their complete activity history
          </span>
        </div>
        ${!state.analyticsData.usersHistory || state.analyticsData.usersHistory.length === 0 ? `
          <p style="text-align: center; color: #718096; padding: 2rem;">Sin detalle de actividad</p>
        ` : `
          <div style="overflow-x: auto;">
            ${state.analyticsData.usersHistory.map(user => {
              const isExpanded = state.expandedUserId === user.user_id
              return `
                <div style="margin-bottom: 1.5rem; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
                  <!-- User Header (Clickable) -->
                  <div onclick="toggleUserHistory(${user.user_id})" style="background: #f7fafc; padding: 1rem 1.5rem; cursor: pointer; display: flex; justify-content: space-between; align-items: center; transition: background 0.2s;" onmouseover="this.style.background='#edf2f7'" onmouseout="this.style.background='#f7fafc'">
                    <div style="display: flex; align-items: center; gap: 1rem;">
                      <i class="fas fa-user-circle" style="font-size: 2rem; color: #667eea;"></i>
                      <div>
                        <div style="font-weight: 600; font-size: 1.1rem; color: #1a202c;">${user.user_name || 'Unknown'}</div>
                        <div style="font-size: 0.875rem; color: #718096;">${user.user_email || 'N/A'}</div>
                      </div>
                      <span style="padding: 0.25rem 0.75rem; background: #e2e8f0; border-radius: 12px; font-size: 0.875rem; margin-left: 1rem;">
                        ${user.user_role || 'N/A'}
                      </span>
                    </div>
                    <div style="display: flex; align-items: center; gap: 2rem;">
                      <div style="text-align: center;">
                        <div style="font-size: 0.75rem; color: #718096; text-transform: uppercase;">Vistas</div>
                        <div style="font-size: 1.25rem; font-weight: 700; color: #667eea;">${user.views || 0}</div>
                      </div>
                      <div style="text-align: center;">
                        <div style="font-size: 0.75rem; color: #718096; text-transform: uppercase;">Descargas</div>
                        <div style="font-size: 1.25rem; font-weight: 700; color: #f5576c;">${user.downloads || 0}</div>
                      </div>
                      <div style="text-align: center;">
                        <div style="font-size: 0.75rem; color: #718096; text-transform: uppercase;">Último acceso</div>
                        <div style="font-size: 0.875rem; font-weight: 600; color: #1a202c;">${user.last_login ? formatDate(user.last_login) : (user.last_activity ? formatDate(user.last_activity) : 'Nunca')}</div>
                      </div>
                      <i class="fas fa-chevron-${isExpanded ? 'up' : 'down'}" style="color: #718096; font-size: 1.25rem;"></i>
                    </div>
                  </div>
                  
                  <!-- User Events (Expandable) -->
                  ${isExpanded ? `
                    <div style="padding: 1.5rem; background: white;">
                      ${user.events && user.events.length > 0 ? `
                        <table class="data-table">
                          <thead>
                            <tr>
                              <th style="width: 140px;">Fecha y hora</th>
                              <th style="width: 100px; text-align: center;">Action</th>
                              <th>Material</th>
                              <th>Línea</th>
                              <th>Tipo</th>
                              <th style="width: 150px;">IP Address</th>
                            </tr>
                          </thead>
                          <tbody>
                            ${user.events.map(event => `
                              <tr>
                                <td style="font-size: 0.875rem; color: #4a5568;">
                                  ${event.timestamp ? formatDate(event.timestamp) : 'N/A'}
                                </td>
                                <td style="text-align: center;">
                                  ${event.event_type === 'view' ? 
                                    '<span style="padding: 0.25rem 0.75rem; background: #dbeafe; color: #1e40af; border-radius: 12px; font-size: 0.75rem; font-weight: 600;"><i class="fas fa-eye"></i> VIEW</span>' :
                                    '<span style="padding: 0.25rem 0.75rem; background: #fce7f3; color: #be185d; border-radius: 12px; font-size: 0.75rem; font-weight: 600;"><i class="fas fa-download"></i> DOWNLOAD</span>'
                                  }
                                </td>
                                <td>
                                  <div style="font-weight: 500; color: #1a202c;">${event.asset_title || 'Unknown Asset'}</div>
                                  <div style="font-size: 0.75rem; color: #718096;">ID: ${event.asset_id || 'N/A'}</div>
                                </td>
                                <td>
                                  <span class="brand-badge" style="background-color: #002f57; font-size: 0.75rem;">
                                    ${event.brand_name || 'N/A'}
                                  </span>
                                </td>
                                <td style="font-size: 0.875rem; color: #718096;">
                                  ${event.material_type || 'N/A'}
                                </td>
                                <td style="font-size: 0.875rem; color: #718096; font-family: monospace;">
                                  ${event.ip_address || 'N/A'}
                                </td>
                              </tr>
                            `).join('')}
                          </tbody>
                        </table>
                        
                        <div style="margin-top: 1rem; padding: 1rem; background: #f7fafc; border-radius: 6px; font-size: 0.875rem; color: #4a5568;">
                          <strong>Eventos:</strong> ${user.events.length} | 
                          <strong>Vistas:</strong> ${user.events.filter(e => e.event_type === 'view').length} | 
                          <strong>Descargas:</strong> ${user.events.filter(e => e.event_type === 'download').length}
                        </div>
                      ` : `
                        <p style="text-align: center; color: #718096; padding: 2rem;">Sin actividad de este usuario</p>
                      `}
                    </div>
                  ` : ''}
                </div>
              `
            }).join('')}
          </div>
        `}
      </div>
      
      <!-- Brand Activity Table -->
      <div style="background: white; border-radius: 12px; padding: 1.5rem; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
        <h2 style="font-size: 1.25rem; font-weight: 600; margin-bottom: 1rem; color: #1a202c;">
          <i class="fas fa-tags"></i>
          Activity by Brand
        </h2>
        ${brandActivity.length === 0 ? `
          <p style="text-align: center; color: #718096; padding: 2rem;">Sin actividad por línea</p>
        ` : `
          <div style="overflow-x: auto;">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Línea</th>
                  <th style="width: 150px; text-align: center;">
                    <i class="fas fa-eye"></i> Vistas
                  </th>
                  <th style="width: 150px; text-align: center;">
                    <i class="fas fa-download"></i> Descargas
                  </th>
                  <th style="width: 150px; text-align: center;">Conversion Rate</th>
                </tr>
              </thead>
              <tbody>
                ${brandActivity.map(brand => {
                  const conversionRate = brand.views > 0 ? ((brand.downloads / brand.views) * 100).toFixed(1) : '0.0'
                  return `
                    <tr>
                      <td>
                        <span class="brand-badge" style="background-color: #002f57;">
                          ${brand.brand_name || 'N/A'}
                        </span>
                      </td>
                      <td style="text-align: center; font-weight: 600;">${brand.views || 0}</td>
                      <td style="text-align: center; font-weight: 600;">${brand.downloads || 0}</td>
                      <td style="text-align: center; font-weight: 600; color: ${parseFloat(conversionRate) > 50 ? '#10b981' : parseFloat(conversionRate) > 25 ? '#f59e0b' : '#ef4444'};">
                        ${conversionRate}%
                      </td>
                    </tr>
                  `
                }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
      
      <!-- All Assets Analytics Table -->
      <div style="background: white; border-radius: 12px; padding: 1.5rem; margin-top: 2rem; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
        <h2 style="font-size: 1.25rem; font-weight: 600; margin-bottom: 1rem; color: #1a202c;">
          <i class="fas fa-chart-bar"></i>
          All Assets Analytics
          <span style="font-size: 0.875rem; font-weight: normal; color: #718096; margin-left: 0.5rem;">
            (${allAssets.length} total assets)
          </span>
        </h2>
        ${allAssets.length === 0 ? `
          <p style="text-align: center; color: #718096; padding: 2rem;">Sin datos de materiales</p>
        ` : `
          <div style="overflow-x: auto;">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Material</th>
                  <th>Línea</th>
                  <th>Categoría</th>
                  <th style="width: 100px; text-align: center;">
                    <i class="fas fa-eye"></i> Vistas
                  </th>
                  <th style="width: 100px; text-align: center;">
                    <i class="fas fa-download"></i> Descargas
                  </th>
                  <th style="width: 100px; text-align: center;">Rate</th>
                  <th style="width: 150px;">Última actividad</th>
                </tr>
              </thead>
              <tbody>
                ${allAssets.map(asset => {
                  const conversionRate = asset.views > 0 ? ((asset.downloads / asset.views) * 100).toFixed(1) : '0.0'
                  const hasActivity = asset.views > 0 || asset.downloads > 0
                  
                  return `
                    <tr style="${!hasActivity ? 'opacity: 0.6;' : ''}">
                      <td>
                        <a href="/asset/${asset.id}" target="_blank" style="color: #002f57; text-decoration: none; font-weight: 500;">
                          ${asset.title || asset.original_filename}
                        </a>
                      </td>
                      <td>
                        <span class="brand-badge" style="background-color: #002f57; font-size: 0.75rem; padding: 0.25rem 0.5rem;">
                          ${asset.brand_display_name || asset.brand_name || 'N/A'}
                        </span>
                      </td>
                      <td style="font-size: 0.875rem; color: #4a5568;">
                        ${asset.material_type || 'N/A'}
                      </td>
                      <td style="text-align: center; font-weight: 600;">
                        ${asset.views || 0}
                      </td>
                      <td style="text-align: center; font-weight: 600;">
                        ${asset.downloads || 0}
                      </td>
                      <td style="text-align: center; font-weight: 600; font-size: 0.875rem; color: ${parseFloat(conversionRate) > 50 ? '#10b981' : parseFloat(conversionRate) > 25 ? '#f59e0b' : '#94a3b8'};">
                        ${conversionRate}%
                      </td>
                      <td style="font-size: 0.875rem; color: #718096;">
                        ${asset.last_activity ? formatDate(asset.last_activity) : 'No activity'}
                      </td>
                    </tr>
                  `
                }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `}
  `
}

// ============================================
// Main Render Function
// ============================================

// ============================================
// Labels Manager
// ============================================

let labelModal = null // { id, name, color, text_color } or null for create

const openLabelModal = (label = null) => {
  labelModal = label ? { ...label } : { name: '', color: '#3b82f6', text_color: '#ffffff' }
  render()
}

const closeLabelModal = () => {
  labelModal = null
  render()
}

const handleSaveLabel = async (e) => {
  e.preventDefault()
  const name = document.getElementById('label-name')?.value?.trim()
  const color = document.getElementById('label-color')?.value || '#3b82f6'
  const text_color = document.getElementById('label-text-color')?.value || '#ffffff'
  if (!name) return showNotification('El nombre es obligatorio', 'error')
  try {
    showLoading()
    if (labelModal?.id) {
      await api.updateLabel(labelModal.id, { name, color, text_color })
      showNotification('Etiqueta actualizada', 'success')
    } else {
      await api.createLabel({ name, color, text_color })
      showNotification('Etiqueta creada', 'success')
    }
    state.labels = await api.getLabels()
    labelModal = null
    render()
  } catch (error) {
    const msg = error?.response?.data?.error || 'Error al guardar la etiqueta'
    showNotification(msg, 'error')
  } finally {
    hideLoading()
  }
}

const handleDeleteLabel = async (labelId, labelName) => {
  if (!confirm(`¿Eliminar la etiqueta "${labelName}"?\n\nSe quitará de todos los assets que la tengan asignada.`)) return
  try {
    showLoading()
    await api.deleteLabel(labelId)
    state.labels = await api.getLabels()
    showNotification('Etiqueta eliminada', 'success')
    render()
  } catch (error) {
    showNotification('Error al eliminar la etiqueta', 'error')
  } finally {
    hideLoading()
  }
}

const renderLabelsPage = () => {
  const presetColors = [
    { bg: '#10b981', fg: '#ffffff', name: 'Verde' },
    { bg: '#3b82f6', fg: '#ffffff', name: 'Azul' },
    { bg: '#f59e0b', fg: '#1a202c', name: 'Ámbar' },
    { bg: '#ef4444', fg: '#ffffff', name: 'Rojo' },
    { bg: '#8b5cf6', fg: '#ffffff', name: 'Violeta' },
    { bg: '#002f57', fg: '#ffffff', name: 'Azul marca' },
    { bg: '#1a202c', fg: '#ffffff', name: 'Negro' },
    { bg: '#e2e8f0', fg: '#1a202c', name: 'Gris claro' },
  ]

  return `
    <div class="page-header">
      <div>
        <h2 class="page-title">Gestor de Etiquetas</h2>
        <p style="color: var(--gray-500); font-size: 0.9rem; margin-top: 0.25rem;">
          Crea etiquetas para destacar tus assets. Se muestran como badges sobre la imagen.
        </p>
      </div>
      <button onclick="openLabelModal()" class="btn-primary" style="display: flex; align-items: center; gap: 0.5rem;">
        <i class="fas fa-plus"></i> Nueva Etiqueta
      </button>
    </div>

    ${labelModal !== null ? `
    <!-- Create/Edit Modal -->
    <div style="position: fixed; inset: 0; background: rgba(0,0,0,0.5); z-index: 100; display: flex; align-items: center; justify-content: center; padding: 1rem;">
      <div style="background: white; border-radius: 12px; padding: 2rem; width: 100%; max-width: 480px; box-shadow: 0 20px 60px rgba(0,0,0,0.3);">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem;">
          <h3 style="font-size: 1.25rem; font-weight: 700; color: var(--gray-900);">
            ${labelModal.id ? 'Editar Etiqueta' : 'Nueva Etiqueta'}
          </h3>
          <button onclick="closeLabelModal()" style="background: none; border: none; cursor: pointer; color: var(--gray-500); font-size: 1.25rem;">
            <i class="fas fa-times"></i>
          </button>
        </div>

        <form onsubmit="handleSaveLabel(event)">
          <div style="margin-bottom: 1.25rem;">
            <label style="display: block; font-size: 0.875rem; font-weight: 600; color: var(--gray-700); margin-bottom: 0.5rem;">
              Nombre *
            </label>
            <input id="label-name" type="text" value="${labelModal.name || ''}" placeholder="Ej: Nuevo, Actualizado, Oferta…"
              class="form-input" style="width: 100%;" required />
          </div>

          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-bottom: 1.25rem;">
            <div>
              <label style="display: block; font-size: 0.875rem; font-weight: 600; color: var(--gray-700); margin-bottom: 0.5rem;">
                Color fondo
              </label>
              <div style="display: flex; align-items: center; gap: 0.5rem;">
                <input id="label-color" type="color" value="${labelModal.color || '#3b82f6'}"
                  style="width: 3rem; height: 2.5rem; border-radius: 6px; border: 2px solid #e2e8f0; cursor: pointer; padding: 2px;" />
                <span id="label-color-hex" style="font-size: 0.8rem; color: var(--gray-600); font-family: monospace;">${labelModal.color || '#3b82f6'}</span>
              </div>
            </div>
            <div>
              <label style="display: block; font-size: 0.875rem; font-weight: 600; color: var(--gray-700); margin-bottom: 0.5rem;">
                Color texto
              </label>
              <div style="display: flex; align-items: center; gap: 0.5rem;">
                <input id="label-text-color" type="color" value="${labelModal.text_color || '#ffffff'}"
                  style="width: 3rem; height: 2.5rem; border-radius: 6px; border: 2px solid #e2e8f0; cursor: pointer; padding: 2px;" />
                <span id="label-text-hex" style="font-size: 0.8rem; color: var(--gray-600); font-family: monospace;">${labelModal.text_color || '#ffffff'}</span>
              </div>
            </div>
          </div>

          <!-- Color presets -->
          <div style="margin-bottom: 1.5rem;">
            <p style="font-size: 0.8rem; font-weight: 600; color: var(--gray-600); margin-bottom: 0.5rem;">Colores rápidos:</p>
            <div style="display: flex; flex-wrap: wrap; gap: 0.4rem;">
              ${presetColors.map(p => `
                <button type="button"
                  onclick="document.getElementById('label-color').value='${p.bg}'; document.getElementById('label-text-color').value='${p.fg}'; document.getElementById('label-color-hex').textContent='${p.bg}'; document.getElementById('label-text-hex').textContent='${p.fg}'; document.getElementById('label-preview').style.backgroundColor='${p.bg}'; document.getElementById('label-preview').style.color='${p.fg}';"
                  style="background-color: ${p.bg}; color: ${p.fg}; border: none; padding: 0.25rem 0.6rem; border-radius: 4px; font-size: 0.7rem; font-weight: 700; cursor: pointer;">
                  ${p.name}
                </button>
              `).join('')}
            </div>
          </div>

          <!-- Live preview -->
          <div style="margin-bottom: 1.5rem; text-align: center;">
            <p style="font-size: 0.8rem; color: var(--gray-500); margin-bottom: 0.5rem;">Vista previa:</p>
            <span id="label-preview"
              style="display: inline-block; background-color: ${labelModal.color || '#3b82f6'}; color: ${labelModal.text_color || '#ffffff'}; font-size: 0.7rem; font-weight: 800; padding: 0.25rem 0.7rem; border-radius: 4px; letter-spacing: 0.08em; text-transform: uppercase;">
              ${labelModal.name || 'ETIQUETA'}
            </span>
          </div>

          <div style="display: flex; gap: 0.75rem; justify-content: flex-end;">
            <button type="button" onclick="closeLabelModal()" class="btn-secondary">Cancelar</button>
            <button type="submit" class="btn-primary">
              <i class="fas fa-save mr-1"></i>
              ${labelModal.id ? 'Guardar cambios' : 'Crear etiqueta'}
            </button>
          </div>
        </form>

        <script>
          // Live preview update
          const colorIn = document.getElementById('label-color')
          const textIn = document.getElementById('label-text-color')
          const nameIn = document.getElementById('label-name')
          const prev = document.getElementById('label-preview')
          if (colorIn) colorIn.addEventListener('input', e => { prev.style.backgroundColor = e.target.value; document.getElementById('label-color-hex').textContent = e.target.value })
          if (textIn) textIn.addEventListener('input', e => { prev.style.color = e.target.value; document.getElementById('label-text-hex').textContent = e.target.value })
          if (nameIn) nameIn.addEventListener('input', e => { prev.textContent = e.target.value || 'ETIQUETA' })
        </script>
      </div>
    </div>
    ` : ''}

    <!-- Labels grid -->
    ${state.labels.length === 0 ? `
      <div style="text-align: center; padding: 4rem 2rem; color: var(--gray-500);">
        <i class="fas fa-tags" style="font-size: 3rem; margin-bottom: 1rem; opacity: 0.4;"></i>
        <p style="font-size: 1.1rem; font-weight: 600; margin-bottom: 0.5rem;">Sin etiquetas</p>
        <p style="font-size: 0.875rem;">Crea tu primera etiqueta con el botón de arriba.</p>
      </div>
    ` : `
      <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 1rem; margin-top: 1.5rem;">
        ${state.labels.map(label => `
          <div style="background: white; border-radius: 10px; border: 1.5px solid #e2e8f0; padding: 1.25rem; display: flex; align-items: center; gap: 1rem;">
            <!-- Badge preview -->
            <span style="display: inline-block; background-color: ${label.color}; color: ${label.text_color}; font-size: 0.7rem; font-weight: 800; padding: 0.3rem 0.8rem; border-radius: 4px; letter-spacing: 0.08em; text-transform: uppercase; white-space: nowrap; min-width: 80px; text-align: center;">
              ${label.name}
            </span>
            <!-- Info -->
            <div style="flex: 1; min-width: 0;">
              <p style="font-weight: 700; color: var(--gray-800); font-size: 0.9rem; margin: 0 0 0.2rem 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${label.name}</p>
              <p style="color: var(--gray-500); font-size: 0.75rem; font-family: monospace; margin: 0;">${label.color} / ${label.text_color}</p>
            </div>
            <!-- Actions -->
            <div style="display: flex; gap: 0.4rem; flex-shrink: 0;">
              <button onclick='openLabelModal(${JSON.stringify(label).replace(/"/g, "&quot;")})'
                class="icon-btn" title="Editar">
                <i class="fas fa-edit"></i>
              </button>
              <button onclick="handleDeleteLabel(${label.id}, '${label.name.replace(/'/g, "\\'")}')"
                class="icon-btn danger" title="Eliminar">
                <i class="fas fa-trash"></i>
              </button>
            </div>
          </div>
        `).join('')}
      </div>
    `}
  `
}

const render = () => {
  const app = $('#app')
  
  if (state.currentPage === 'login') {
    app.innerHTML = renderLoginPage() + renderForgotPasswordModal()
    return
  }
  
  if (state.currentPage === 'reset-password') {
    app.innerHTML = renderResetPasswordForm()
    return
  }
  
  let pageContent = ''
  
  switch (state.currentPage) {
    case 'dashboard':
      pageContent = window.BCAdmin?.home ? BCAdmin.renderPage('dashboard') : renderDashboard()
      break
    case 'assets':
      pageContent = window.BCAdmin?.lib ? BCAdmin.renderPage('assets') : renderAssetsPage()
      break
    case 'instructions':
      pageContent = window.BCAdmin?.lib ? BCAdmin.renderPage('instructions') : renderInstructionsPage()
      break
    case 'users':
      // v2: users with filters, countries and invitation links (admin-people.js)
      pageContent = window.BCAdmin ? BCAdmin.renderPage('users') : renderUsersPage()
      break
    case 'brands':
      pageContent = window.BCAdmin?.tax ? BCAdmin.renderPage('brands') : renderBrandsPage()
      break
    case 'categories':
      pageContent = window.BCAdmin?.tax ? BCAdmin.renderPage('categories') : renderCategoriesPage()
      break
    case 'analytics':
      pageContent = renderAnalyticsPage()
      break
    case 'reports':
      pageContent = renderReportsPage()
      break
    case 'labels':
      pageContent = window.BCAdmin?.tax ? BCAdmin.renderPage('labels') : renderLabelsPage()
      break
    case 'quality':
    case 'kits':
    case 'digest':
    case 'roles':
    case 'geo':
    case 'zone':
      pageContent = window.BCAdmin ? BCAdmin.renderPage(state.currentPage) : ''
      break
  }
  
  app.innerHTML = `
    <a class="ux-skip" href="#main-content" onclick="event.preventDefault(); const m = document.getElementById('main-content'); m.focus(); m.scrollIntoView()">Saltar al contenido</a>
    <div class="app-wrapper">
      ${renderHeader()}
      <div class="app-main">
        ${renderSidebar()}
        <main class="app-content" id="main-content" tabindex="-1">
          ${pageContent}
        </main>
      </div>
    </div>
    
    <div id="modals-container"></div>
    
    ${state.loading ? `
      <div class="loading-overlay">
        <div class="loading-spinner">
          <div class="spinner"></div>
          <p style="color: var(--gray-700); font-weight: 500;">Cargando…</p>
        </div>
      </div>
    ` : ''}
  `
  
  // ⚠️ CRITICAL FIX: Only render modals if they don't exist yet
  // This prevents losing user input when modals are open
  const modalsContainer = $('#modals-container')
  if (modalsContainer && !modalsContainer.hasChildNodes()) {
    renderModalsContainer()
  }

  // Draw report charts after the DOM is updated (canvases must exist)
  if (state.currentPage === 'reports' && state.reportsData.data && !state.reportsData.loading) {
    requestAnimationFrame(() => drawReportsCharts())
  }
  window.BCAdmin?.afterRender?.()
}

// NEW FUNCTION: Render modals independently
const renderModalsContainer = () => {
  const modalsContainer = $('#modals-container')
  if (!modalsContainer) return
  
  modalsContainer.innerHTML = `
    ${renderUploadModal()}
    ${renderAssetEditModal()}
    ${renderBulkEditModal()}
    ${renderForgotPasswordModal()}
    ${renderResetPasswordForm()}
    ${renderUserModal()}
    ${renderPasswordModal()}
    ${renderBrandModal()}
    ${renderMaterialTypeModal()}
    ${renderCountriesDatalist()}
    ${renderAssetDownloadsModal()}
  `
}

// ============================================
// Initialize Application
// ============================================

document.addEventListener('DOMContentLoaded', async () => {
  // Check for password reset token in URL
  const urlParams = new URLSearchParams(window.location.search)
  const resetToken = urlParams.get('token')
  
  if (resetToken) {
    // Validate token and show reset password form
    try {
      const response = await fetch(`/api/auth/verify-reset-token?token=${resetToken}`)
      const result = await response.json()
      
      if (result.valid) {
        state.resetToken = resetToken
        state.showResetPasswordForm = true
        state.currentPage = 'reset-password'
      } else {
        showNotification('❌ El enlace de recuperación es inválido o ha expirado', 'error')
      }
    } catch (error) {
      console.error('Token validation error:', error)
      showNotification('Error al validar el enlace', 'error')
    }
  }
  
  await checkAuth()
  render()
})

// Copy asset shareable link
const copyAssetLink = (assetId) => {
  const assetUrl = `${window.location.origin}/asset/${assetId}`
  
  // Try to copy to clipboard
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(assetUrl)
      .then(() => {
        showNotification('Enlace copiado', 'success')
      })
      .catch(() => {
        // Fallback
        fallbackCopy(assetUrl)
      })
  } else {
    fallbackCopy(assetUrl)
  }
}

const copyBrandLink = (brandName) => {
  const brandUrl = `${window.location.origin}/brand/${brandName}`
  
  // Try to copy to clipboard
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(brandUrl)
      .then(() => {
        showNotification('Enlace de la línea copiado', 'success')
      })
      .catch(() => {
        // Fallback
        fallbackCopy(brandUrl)
      })
  } else {
    fallbackCopy(brandUrl)
  }
}

const trackDownload = async (assetId) => {
  try {
    if (!state.currentUser) return
    await axios.post('/api/analytics/track/download', {
      assetId: parseInt(assetId)
    })
    
    console.log('✅ Download tracked:', assetId)
  } catch (error) {
    console.error('❌ Failed to track download:', error)
  }
}

// Fallback copy method
const fallbackCopy = (text) => {
  const textArea = document.createElement('textarea')
  textArea.value = text
  textArea.style.position = 'fixed'
  textArea.style.left = '-9999px'
  document.body.appendChild(textArea)
  textArea.select()
  
  try {
    document.execCommand('copy')
    showNotification('Enlace copiado', 'success')
  } catch (err) {
    showNotification('❌ Failed to copy link', 'error')
  }
  
  document.body.removeChild(textArea)
}
