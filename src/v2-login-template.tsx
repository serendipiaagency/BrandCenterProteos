// Brand Center PBSerum v2 — login page. Same API and session storage as
// public/static/catalog-login.js (POST /api/public/login, catalog_token /
// catalog_user); front end in public/static/v2/login-v2.js.
import type { FC } from 'hono/jsx'

export const V2LoginPage: FC = () => {
  return (
    <html lang="es">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta name="robots" content="noindex, nofollow" />
        <title>Iniciar sesión · Brand Center PBSerum</title>
        <link rel="icon" href="/static/v2/brand/pbserum-favicon-32.png" sizes="32x32" />
        <link rel="icon" href="/static/v2/brand/pbserum-favicon-192.png" sizes="192x192" />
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
            <symbol id="i-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></symbol>
            <symbol id="i-eye" viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></symbol>
            <symbol id="i-eye-off" viewBox="0 0 24 24"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"></path><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"></path><line x1="1" y1="1" x2="23" y2="23"></line></symbol>
            <symbol id="i-link" viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></symbol>
            <symbol id="i-layers" viewBox="0 0 24 24"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></symbol>
            <symbol id="i-alert" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></symbol>
            <symbol id="i-check" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"></polyline></symbol>
            <symbol id="i-arrow" viewBox="0 0 24 24"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></symbol>
            <symbol id="i-back" viewBox="0 0 24 24"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></symbol>
          </defs>
        </svg>

        <div class="lg-shell">
          <section class="lg-brand" aria-hidden="true">
            <div class="lg-brand__top">
              <img src="/static/v2/brand/pbserum-logo-white.svg" alt="PBSerum" class="lg-wordmark" width="160" height="28" />
              <span class="lg-brand__name lg-brand__name--product">Brand Center</span>
            </div>

            <div class="lg-brand__copy">
              <p class="lg-brand__eyebrow">Para distribuidores y equipos PBSerum</p>
              <h1 class="lg-brand__title">Todos los materiales de marca, en un solo lugar.</h1>
              <ul class="lg-brand__points">
                <li><span class="lg-brand__point-icon"><svg class="lg-icon"><use href="#i-search"></use></svg></span>Encuentra cualquier material en segundos</li>
                <li><span class="lg-brand__point-icon"><svg class="lg-icon"><use href="#i-layers"></use></svg></span>Previsualízalo antes de descargarlo</li>
                <li><span class="lg-brand__point-icon"><svg class="lg-icon"><use href="#i-link"></use></svg></span>Comparte una selección con un solo enlace</li>
              </ul>
            </div>

            <div class="lg-showcase">
              <div class="lg-float lg-float--a">
                <div class="lg-float__thumb lg-float__thumb--navy"><span class="lg-bottle"></span></div>
                <div class="lg-float__body"><b>VELURIA</b><small>Díptico tratamiento · PDF</small></div>
              </div>
              <div class="lg-float lg-float--b">
                <div class="lg-float__thumb lg-float__thumb--blue"><span class="lg-bottle"></span></div>
                <div class="lg-float__body"><b>REVEAL</b><small>Pack redes sociales · ZIP</small></div>
                <span class="lg-float__badge">Nuevo</span>
              </div>
              <div class="lg-float lg-float--c">
                <div class="lg-float__thumb lg-float__thumb--slate"><span class="lg-bottle"></span></div>
                <div class="lg-float__body"><b>SMARTKER</b><small>Vídeo demostración · MP4</small></div>
              </div>
            </div>

            <p class="lg-brand__foot">© Proteos Biotech</p>
          </section>

          <main class="lg-panel">
            <div class="lg-card">
              <div class="lg-card__mobile-brand">
                <img src="/static/v2/brand/pbserum-logo.svg" alt="PBSerum" class="lg-wordmark" width="130" height="23" />
                <span>Brand Center</span>
              </div>

              <div id="view-login">
                <h2 class="lg-card__title">Inicia sesión</h2>
                <p class="lg-card__subtitle">Accede con el email y la contraseña que te ha facilitado PBSerum.</p>

                <div class="lg-notice" id="redirect-notice" hidden>
                  <svg class="lg-icon"><use href="#i-link"></use></svg>
                  <span>Inicia sesión para abrir el enlace que te han compartido.</span>
                </div>

                <div class="lg-alert" id="error-message" role="alert" hidden>
                  <svg class="lg-icon"><use href="#i-alert"></use></svg>
                  <span id="error-text"></span>
                </div>

                <form id="login-form" class="lg-form" novalidate>
                  <div class="lg-field">
                    <label class="lg-label" for="email">Email</label>
                    <input class="lg-input" type="email" id="email" name="email" autocomplete="username" inputmode="email" placeholder="nombre@empresa.com" required />
                  </div>

                  <div class="lg-field">
                    <div class="lg-label-row">
                      <label class="lg-label" for="password">Contraseña</label>
                      <a class="lg-link lg-link--small" href="/forgot-password">¿La has olvidado?</a>
                    </div>
                    <div class="lg-password">
                      <input class="lg-input" type="password" id="password" name="password" autocomplete="current-password" placeholder="Tu contraseña" required />
                      <button type="button" class="lg-password__toggle" id="toggle-password" aria-label="Mostrar contraseña" aria-pressed="false">
                        <svg class="lg-icon"><use href="#i-eye"></use></svg>
                      </button>
                    </div>
                    <p class="lg-hint" id="caps-hint" hidden>Bloqueo de mayúsculas activado</p>
                  </div>

                  <label class="lg-check">
                    <input type="checkbox" id="remember" checked />
                    <span>Mantener la sesión iniciada en este dispositivo</span>
                  </label>

                  <button type="submit" class="lg-submit" id="submit-button">
                    <span class="lg-submit__label">Entrar</span>
                    <svg class="lg-icon"><use href="#i-arrow"></use></svg>
                  </button>
                </form>

                <div class="lg-divider"><span>¿Aún no tienes acceso?</span></div>
                <button type="button" class="lg-secondary" id="show-request">Solicitar acceso</button>
              </div>

              <div id="view-request" hidden>
                <button type="button" class="lg-back" id="back-to-login"><svg class="lg-icon"><use href="#i-back"></use></svg> Volver</button>
                <h2 class="lg-card__title">Solicitar acceso</h2>
                <p class="lg-card__subtitle">Cuéntanos quién eres y el equipo de PBSerum revisará tu solicitud.</p>

                <div class="lg-alert" id="request-error" role="alert" hidden>
                  <svg class="lg-icon"><use href="#i-alert"></use></svg>
                  <span id="request-error-text"></span>
                </div>

                <form id="request-form" class="lg-form" novalidate>
                  <div class="lg-field">
                    <label class="lg-label" for="req-name">Nombre y apellidos</label>
                    <input class="lg-input" type="text" id="req-name" autocomplete="name" required maxlength="120" />
                  </div>
                  <div class="lg-field">
                    <label class="lg-label" for="req-email">Email profesional</label>
                    <input class="lg-input" type="email" id="req-email" autocomplete="email" required maxlength="160" />
                  </div>
                  <div class="lg-field">
                    <label class="lg-label" for="req-company">Empresa y país</label>
                    <input class="lg-input" type="text" id="req-company" autocomplete="organization" placeholder="Ej.: Distribuciones Norte, México" required maxlength="160" />
                  </div>
                  <div class="lg-field">
                    <label class="lg-label" for="req-message">¿Qué materiales necesitas? <span class="lg-optional">(opcional)</span></label>
                    <textarea class="lg-input lg-textarea" id="req-message" rows={3} maxlength="1000"></textarea>
                  </div>
                  <button type="submit" class="lg-submit" id="request-button">
                    <span class="lg-submit__label">Enviar solicitud</span>
                    <svg class="lg-icon"><use href="#i-arrow"></use></svg>
                  </button>
                </form>
              </div>

              <div id="view-request-done" hidden>
                <div class="lg-success-icon"><svg class="lg-icon"><use href="#i-check"></use></svg></div>
                <h2 class="lg-card__title">Solicitud enviada</h2>
                <p class="lg-card__subtitle">Gracias. El equipo de PBSerum revisará tu solicitud y te escribirá al email que has indicado.</p>
                <button type="button" class="lg-secondary" id="done-back">Volver a iniciar sesión</button>
              </div>
            </div>

            <p class="lg-panel__foot">
              ¿Gestionas el Brand Center? <a class="lg-link" href="/admin">Acceso al panel de administración</a>
            </p>
          </main>
        </div>

        <script src="https://cdn.jsdelivr.net/npm/axios@1.6.0/dist/axios.min.js"></script>
        <script src="/static/v2/login-v2.js?v=2"></script>
      </body>
    </html>
  )
}
