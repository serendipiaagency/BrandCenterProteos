// ============================================
// Brand Center PBSerum v2 — login page.
// Same API and session storage as public/static/catalog-login.js:
// POST /api/public/login, then catalog_token + catalog_user in
// localStorage ("remember me") or sessionStorage.
// ============================================

const DEFAULT_TARGET = '/catalog-v2'

const $ = (id) => document.getElementById(id)

function storage(kind) {
  try {
    return kind === 'session' ? window.sessionStorage : window.localStorage
  } catch {
    return null
  }
}

function readToken() {
  return storage('local')?.getItem('catalog_token') || storage('session')?.getItem('catalog_token') || null
}

function clearSession() {
  ;['local', 'session'].forEach((kind) => {
    const s = storage(kind)
    if (!s) return
    s.removeItem('catalog_token')
    s.removeItem('catalog_user')
  })
}

// Only same-site paths (a single leading "/") — never an open redirect,
// and never back to /login itself.
function getRedirectTarget() {
  const target = new URLSearchParams(window.location.search).get('redirect')
  if (!target) return DEFAULT_TARGET
  let decoded = target
  try {
    decoded = decodeURIComponent(target)
  } catch {
    return DEFAULT_TARGET
  }
  if (!decoded.startsWith('/') || decoded.startsWith('//') || decoded.startsWith('/login')) return DEFAULT_TARGET
  return decoded
}

// ---- Already signed in? Verify the token before redirecting, so a stale
// token doesn't bounce the viewer between login and the catalog. ----
async function redirectIfSignedIn() {
  const token = readToken()
  if (!token) return
  try {
    const response = await axios.post('/api/public/verify-token', { token })
    if (response.data && response.data.valid) {
      window.location.replace(getRedirectTarget())
      return
    }
  } catch {
    // invalid or expired — fall through and clear it
  }
  clearSession()
}

// ---- Feedback helpers ----
function showError(boxId, textId, message) {
  $(textId).textContent = message
  $(boxId).hidden = false
}

function hideError(boxId) {
  $(boxId).hidden = true
}

function shake(element) {
  element.classList.remove('lg-shake')
  void element.offsetWidth // restart the animation
  element.classList.add('lg-shake')
}

function setBusy(button, busy, idleLabel, busyLabel) {
  button.setAttribute('aria-busy', String(busy))
  button.disabled = busy
  button.querySelector('.lg-submit__label').textContent = busy ? busyLabel : idleLabel
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function markInvalid(input, invalid) {
  input.setAttribute('aria-invalid', String(invalid))
}

// ---- Login ----
async function handleLogin(event) {
  event.preventDefault()
  hideError('error-message')

  const emailInput = $('email')
  const passwordInput = $('password')
  const email = emailInput.value.trim()
  const password = passwordInput.value

  const emailInvalid = !EMAIL_RE.test(email)
  const passwordInvalid = password.length === 0
  markInvalid(emailInput, emailInvalid)
  markInvalid(passwordInput, passwordInvalid)
  if (emailInvalid || passwordInvalid) {
    showError('error-message', 'error-text', emailInvalid ? 'Escribe un email válido.' : 'Escribe tu contraseña.')
    ;(emailInvalid ? emailInput : passwordInput).focus()
    shake($('login-form'))
    return
  }

  const button = $('submit-button')
  setBusy(button, true, 'Entrar', 'Entrando…')

  try {
    const response = await axios.post('/api/public/login', { email, password, remember: $('remember').checked })
    if (!response.data.success) throw Object.assign(new Error(response.data.message), { status: 401 })

    const target = $('remember').checked ? storage('local') : storage('session')
    if (target) {
      target.setItem('catalog_token', response.data.token)
      target.setItem('catalog_user', JSON.stringify(response.data.user))
    }
    window.location.replace(getRedirectTarget())
  } catch (error) {
    const status = error.response ? error.response.status : error.status
    const message = status === 401
      ? 'Email o contraseña incorrectos. Revísalos e inténtalo de nuevo.'
      : !error.response && !error.status
        ? 'No hay conexión con el servidor. Comprueba tu conexión e inténtalo de nuevo.'
        : 'No se pudo iniciar sesión. Inténtalo de nuevo en unos minutos.'
    showError('error-message', 'error-text', message)
    shake($('login-form'))
    setBusy(button, false, 'Entrar', 'Entrando…')
    passwordInput.select()
  }
}

// ---- Password visibility + caps lock ----
function togglePassword() {
  const input = $('password')
  const button = $('toggle-password')
  const show = input.type === 'password'
  input.type = show ? 'text' : 'password'
  button.setAttribute('aria-pressed', String(show))
  button.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña')
  button.querySelector('use').setAttribute('href', show ? '#i-eye-off' : '#i-eye')
  input.focus()
}

function updateCapsHint(event) {
  if (typeof event.getModifierState !== 'function') return
  $('caps-hint').hidden = !event.getModifierState('CapsLock')
}

// ---- Access request (existing POST /api/public/request endpoint) ----
function showView(name) {
  ;['login', 'request', 'request-done'].forEach((v) => {
    $(`view-${v}`).hidden = v !== name
  })
  const focusTarget = { login: 'email', request: 'req-name', 'request-done': 'done-back' }[name]
  $(focusTarget)?.focus()
}

async function handleRequest(event) {
  event.preventDefault()
  hideError('request-error')

  const fields = {
    name: $('req-name'),
    email: $('req-email'),
    company: $('req-company'),
  }
  const values = {
    name: fields.name.value.trim(),
    email: fields.email.value.trim(),
    company: fields.company.value.trim(),
    message: $('req-message').value.trim(),
  }
  const invalid = {
    name: values.name.length < 2,
    email: !EMAIL_RE.test(values.email),
    company: values.company.length < 2,
  }
  Object.entries(fields).forEach(([key, input]) => markInvalid(input, invalid[key]))
  const firstInvalid = Object.keys(invalid).find((key) => invalid[key])
  if (firstInvalid) {
    showError('request-error', 'request-error-text', 'Completa tu nombre, un email válido y tu empresa.')
    fields[firstInvalid].focus()
    shake($('request-form'))
    return
  }

  const button = $('request-button')
  setBusy(button, true, 'Enviar solicitud', 'Enviando…')
  try {
    await axios.post('/api/public/request', {
      name: values.name,
      email: values.email,
      subject: 'Solicitud de acceso al Brand Center',
      message: `Empresa y país: ${values.company}${values.message ? `\n\n${values.message}` : ''}`,
      language: 'es',
    })
    $('request-form').reset()
    showView('request-done')
  } catch {
    showError('request-error', 'request-error-text', 'No se pudo enviar la solicitud. Inténtalo de nuevo en unos minutos.')
  } finally {
    setBusy(button, false, 'Enviar solicitud', 'Enviando…')
  }
}

// ---- Init ----
document.addEventListener('DOMContentLoaded', () => {
  if (new URLSearchParams(window.location.search).get('redirect')) {
    $('redirect-notice').hidden = false
  }

  $('login-form').addEventListener('submit', handleLogin)
  $('toggle-password').addEventListener('click', togglePassword)
  $('password').addEventListener('keydown', updateCapsHint)
  $('password').addEventListener('keyup', updateCapsHint)
  ;['email', 'password'].forEach((id) => $(id).addEventListener('input', (e) => markInvalid(e.target, false)))

  $('show-request').addEventListener('click', () => {
    $('req-email').value = $('email').value.trim()
    showView('request')
  })
  $('back-to-login').addEventListener('click', () => showView('login'))
  $('done-back').addEventListener('click', () => showView('login'))
  $('request-form').addEventListener('submit', handleRequest)

  redirectIfSignedIn()
})
