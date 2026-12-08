# Paso a producción de la v2

Guion para publicar la v2 en https://brandcenter.pbserum.com. **No se ejecuta nada
de esto sin el OK expreso.** Todo lo que toca producción está protegido: los scripts
exigen `--production --confirm-production`, y la publicación solo ocurre al fusionar
en `main`.

Duración estimada: unos 30–45 minutos. Conviene hacerlo en un momento de poco uso
(por ejemplo, a primera hora de un día laborable en España).

---

## Qué cambia para los distribuidores

- **Tendrán que volver a iniciar sesión una vez.** Las sesiones antiguas dejan de valer
  porque ahora van firmadas.
- Sus contraseñas siguen siendo las mismas: solo se guardan cifradas.
- Los enlaces antiguos (`/catalog`, `/brand/…`, `/category/…`) llevan al catálogo
  nuevo.
- Ven solo los materiales de sus líneas y sus países, en su idioma por defecto (pueden
  quitar ese filtro).

## Antes del día del paso

1. **Revisión con el cliente en v2**, incluido el Excel de clasificación (Panel →
   Regiones y países → Excel de clasificación).
2. **Decidir qué configuración de v2 se lleva a producción.** La base de datos de v2
   es una copia: lo que se configure solo en v2 no pasa solo a producción. Eso incluye
   area managers, kits, roles nuevos, países movidos de región y materiales privados.
   Dos opciones:
   - a) repetirlo en el panel de producción después del paso (lo más sencillo si es
     poco);
   - b) preparar un script que lo copie (se hace bajo petición).
3. **Avisar a los distribuidores** (texto propuesto al final).
4. **Revisar el estado de producción** (solo lectura):
   ```
   CLOUDFLARE_API_TOKEN=… node scripts/prod-preflight.mjs
   ```
   Resultado del 4 de diciembre:
   - 181 usuarios activos y 278 materiales;
   - 184 contraseñas en texto plano y 86 filas de historial en texto plano;
   - las tablas de v2 no existen todavía;
   - las líneas provisionales siguen activas;
   - falta `SESSION_SECRET`.

## El día del paso

Todos los comandos con `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID=31ed53ac2e7ebd095af5b7c407885124`.

1. **Punto de restauración de la base de datos.** D1 guarda 30 días de historial.
   ```
   npx wrangler d1 time-travel info brand-portal-db
   ```
   Anotar el *bookmark*. Sirve para volver exactamente a este momento.

2. **Clave de sesiones** (aleatoria, solo para producción):
   ```
   openssl rand -base64 48 | npx wrangler pages secret put SESSION_SECRET --project-name brandcenter-pbserum
   ```

3. **Tablas nuevas.** Solo añaden tablas y columnas; no borran nada.
   ```
   npx wrangler d1 execute brand-portal-db --remote --file migrations/0010_v2_favorites_kits.sql
   npx wrangler d1 execute brand-portal-db --remote --file migrations/0011_v2_countries_roles.sql
   npx wrangler d1 execute brand-portal-db --remote --file migrations/0012_v2_user_roles.sql
   ```

4. **Clasificación por países y limpieza de líneas provisionales.** Primero en modo
   prueba; el script se para si algún distribuidor fuera a perder un material.
   ```
   node scripts/v2-classify.mjs --production --confirm-production --dry-run
   node scripts/v2-classify.mjs --production --confirm-production
   ```

5. **Limpieza del catálogo** (duplicados, categorías e idiomas). Es reversible con
   `--undo`.
   ```
   node scripts/v2-catalog-cleanup.mjs --production --confirm-production --dry-run
   node scripts/v2-catalog-cleanup.mjs --production --confirm-production
   ```

6. **Fusionar `v2` en `main`.** Al fusionar, GitHub publica la v2 en producción.

   **Importante (desde el 8 de diciembre de 2026):** la PR #3 se fusionó antes de
   tiempo y se revirtió en `main` (commit `424bcb3`).
   - Por eso una fusión normal de `v2` no vuelve a traer esos cambios.
   - Antes hay que deshacer la reversión en `main` (`git revert 424bcb3`) dentro de la
     misma PR de paso a producción, y después fusionar lo nuevo de `v2`.
   - Ese commit no puede llegar a `main` antes de los pasos 1–5.
   - Los pasos 6 y 7 van seguidos, sin pausa entre ellos.
   - El `wrangler.jsonc` de la rama ya apunta a la base de datos y al almacenamiento de
     producción.
   - Si alguien lo cambiara por error, el despliegue se detiene antes de publicar.

7. **Cifrar las contraseñas**, justo cuando termine el despliegue: el código antiguo
   no sabe leer contraseñas cifradas.
   ```
   node scripts/hash-passwords.mjs --production --confirm-production
   ```

8. **Comprobaciones** (unos 10 minutos):
   - entrar en el catálogo con una cuenta de distribuidor real y con una de marketing;
   - descargar un archivo;
   - en el panel: Usuarios, Calidad del catálogo y Métricas por zona;
   - abrir un enlace antiguo `/catalog` y ver que lleva al catálogo nuevo;
   - comprobar que la API rechaza peticiones sin sesión:
     `curl -s -o /dev/null -w '%{http_code}' https://brandcenter.pbserum.com/api/assets` debe dar `401`.

## Si algo va mal (vuelta atrás)

1. **Código:** revertir la fusión en `main` (`git revert -m 1 <commit de la fusión>` y
   push). GitHub vuelve a publicar la versión anterior.
2. **Datos:**
   ```
   npx wrangler d1 time-travel restore brand-portal-db --bookmark=<bookmark del paso 1>
   ```
   Esto también deshace lo ocurrido entre el paso 1 y la restauración (accesos y
   descargas de esos minutos).
3. **Clave:** la clave `SESSION_SECRET` puede quedarse; el código antiguo no la usa.

## Arreglo urgente opcional (sin esperar a la v2)

`docs/produccion/hotfix-subida-simple.patch` corrige en el código actual de producción
el fallo de la subida simple, que pierde título, descripción, líneas y categoría.

- Se aplica sobre `main` con `git apply`.
- Está comprobado que aplica limpio.
- Cambia solo `public/static/app.js` y la versión del script.

## Texto propuesto para avisar a los distribuidores

> **Asunto:** Nuevo Brand Center de PBSerum
>
> Hola:
>
> El [fecha] estrenamos el nuevo Brand Center: un buscador más rápido, filtros por
> idioma y categoría, favoritos guardados en tu cuenta y descarga de varios materiales
> a la vez en un ZIP.
>
> Ese día tendrás que volver a iniciar sesión una vez, con tu email y tu contraseña de
> siempre. Si no la recuerdas, usa «¿La has olvidado?» en la pantalla de acceso.
>
> Un saludo,
> El equipo de PBSerum
