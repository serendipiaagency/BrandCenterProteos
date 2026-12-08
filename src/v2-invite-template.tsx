// Brand Center PBSerum v2 — invitation link page (/invite/:token). The person
// creates their password and is signed in straight away. API:
// GET/POST /api/public/invite/:token (src/v2-people.ts).
import type { FC } from 'hono/jsx'

const script = `
(function () {
  var token = location.pathname.split('/').pop();
  var $ = function (id) { return document.getElementById(id); };
  function show(id) { ['invite-loading', 'invite-form-view', 'invite-invalid'].forEach(function (v) { $(v).hidden = v !== id; }); }
  function error(msg) { $('invite-error-text').textContent = msg; $('invite-error').hidden = false; }

  fetch('/api/public/invite/' + encodeURIComponent(token)).then(function (r) { return r.json(); }).then(function (d) {
    if (!d.valid) return show('invite-invalid');
    $('invite-name').textContent = (d.name || '').split(' ')[0] || '';
    $('invite-email').textContent = d.email;
    show('invite-form-view');
    $('password').focus();
  }).catch(function () { show('invite-invalid'); });

  $('toggle-password').addEventListener('click', function () {
    var on = $('password').type === 'password';
    $('password').type = $('password2').type = on ? 'text' : 'password';
    this.setAttribute('aria-pressed', String(on));
    this.setAttribute('aria-label', on ? 'Ocultar contraseña' : 'Mostrar contraseña');
  });

  $('invite-form').addEventListener('submit', function (e) {
    e.preventDefault();
    $('invite-error').hidden = true;
    var pw = $('password').value.trim(), pw2 = $('password2').value.trim();
    if (pw.length < 8) return error('La contraseña debe tener al menos 8 caracteres.');
    if (/\\s/.test(pw)) return error('La contraseña no puede tener espacios.');
    if (pw !== pw2) return error('Las dos contraseñas no coinciden.');
    var btn = $('invite-submit');
    btn.setAttribute('aria-busy', 'true'); btn.disabled = true;
    fetch('/api/public/invite/' + encodeURIComponent(token), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: pw })
    }).then(function (r) { return r.json(); }).then(function (d) {
      if (!d.success) { btn.removeAttribute('aria-busy'); btn.disabled = false; return error(d.message || 'No se pudo crear la contraseña.'); }
      try {
        localStorage.setItem('catalog_token', d.token);
        localStorage.setItem('catalog_user', JSON.stringify(d.user));
      } catch (err) {}
      var perms = (d.user && d.user.permissions) || [];
      var panel = perms.indexOf('assets.manage') >= 0 || perms.indexOf('users.view') >= 0 || perms.indexOf('analytics.view') >= 0;
      location.replace(panel && perms.indexOf('catalog.all') < 0 ? '/admin' : '/catalog-v2');
    }).catch(function () { btn.removeAttribute('aria-busy'); btn.disabled = false; error('No se pudo conectar. Inténtalo de nuevo.'); });
  });
})();
`

export const V2InvitePage: FC = () => {
  return (
    <html lang="es">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta name="robots" content="noindex, nofollow" />
        <meta name="referrer" content="no-referrer" />
        <title>Crear contraseña · Brand Center PBSerum</title>
        <link rel="icon" href="/static/v2/brand/pbserum-favicon-32.png" sizes="32x32" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
        <link href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600;700&family=Schibsted+Grotesk:wght@500;600;700&display=swap" rel="stylesheet" />
        <link href="/static/v2/tokens.css?v=5" rel="stylesheet" />
        <link href="/static/v2/components.css?v=14" rel="stylesheet" />
        <link href="/static/v2/login.css?v=5" rel="stylesheet" />
      </head>
      <body class="lg-body">
        <svg width="0" height="0" style="position:absolute;" aria-hidden="true">
          <defs>
            <symbol id="i-eye" viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></symbol>
            <symbol id="i-alert" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></symbol>
            <symbol id="i-arrow" viewBox="0 0 24 24"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></symbol>
          </defs>
        </svg>
        <div class="lg-shell lg-shell--single">
          <main class="lg-panel">
            <div class="lg-card">
              <div class="lg-card__mobile-brand lg-card__brand-always">
                <img src="/static/v2/brand/pbserum-logo.svg" alt="PBSerum" class="lg-wordmark" width="130" height="23" />
                <span>Brand Center</span>
              </div>

              <p id="invite-loading" class="lg-card__subtitle">Comprobando tu enlace…</p>

              <div id="invite-invalid" hidden>
                <h2 class="lg-card__title">Este enlace ya no es válido</h2>
                <p class="lg-card__subtitle">Puede que haya caducado (duran 7 días) o que ya se haya usado. Pide a tu contacto de PBSerum que te envíe uno nuevo.</p>
                <p><a class="lg-link" href="/login">Ir a iniciar sesión</a></p>
              </div>

              <div id="invite-form-view" hidden>
                <h2 class="lg-card__title">Hola <span id="invite-name"></span>, crea tu contraseña</h2>
                <p class="lg-card__subtitle">Entrarás al Brand Center con <strong id="invite-email"></strong> y esta contraseña.</p>
                <div class="lg-alert" id="invite-error" role="alert" hidden>
                  <svg class="lg-icon"><use href="#i-alert"></use></svg>
                  <span id="invite-error-text"></span>
                </div>
                <form id="invite-form" class="lg-form" novalidate>
                  <div class="lg-field">
                    <label class="lg-label" for="password">Contraseña nueva</label>
                    <div class="lg-password">
                      <input class="lg-input" type="password" id="password" autocomplete="new-password" placeholder="Mínimo 8 caracteres" minlength="8" required />
                      <button type="button" class="lg-password__toggle" id="toggle-password" aria-label="Mostrar contraseña" aria-pressed="false">
                        <svg class="lg-icon"><use href="#i-eye"></use></svg>
                      </button>
                    </div>
                  </div>
                  <div class="lg-field">
                    <label class="lg-label" for="password2">Repite la contraseña</label>
                    <input class="lg-input" type="password" id="password2" autocomplete="new-password" required />
                  </div>
                  <button type="submit" class="lg-submit" id="invite-submit">
                    <span class="lg-submit__label">Crear contraseña y entrar</span>
                    <svg class="lg-icon"><use href="#i-arrow"></use></svg>
                  </button>
                </form>
              </div>
            </div>
          </main>
        </div>
        <script dangerouslySetInnerHTML={{ __html: script }} />
      </body>
    </html>
  )
}
