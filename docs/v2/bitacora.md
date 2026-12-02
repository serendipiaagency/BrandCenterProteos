# Bitácora de mejoras — Brand Center v2

Registro de las mejoras aplicadas en la versión v2 (rama `v2`, entorno de pruebas
https://brandcenter-pbserum-v2.pages.dev). **Producción no se ha tocado**: nada de
esto está en https://brandcenter.pbserum.com hasta que se apruebe el paso a producción.

---

## 2 de diciembre de 2026 — Las 5 mejoras

### 1. Seguridad básica (Fase 0)

**Qué cambia**

- **Contraseñas cifradas.** Se guardan con PBKDF2-SHA256 (100.000 iteraciones y una
  sal distinta por usuario). Ya no hay contraseñas en texto plano en la base de datos.
  - Las 184 cuentas de v2 están cifradas.
  - Una cuenta antigua que aún tuviera texto plano se cifra sola la primera vez que
    alguien entra con ella.
- **Sesiones firmadas.** Al entrar, el servidor emite un token firmado (HMAC) con
  caducidad: 30 días con «Recordarme» y 12 horas sin él.
  - Además va en una cookie `HttpOnly`, que el JavaScript de la página no puede leer.
  - Antes el token era el número de usuario codificado y cualquiera podía fabricarlo.
- **API protegida por roles.** Toda la API exige sesión. Las escrituras exigen
  Admin/Marketing; usuarios, informes, actividad y emails exigen Admin.
  - El servidor ya no se fía de `?userId=` ni de `currentUserId`: antes bastaba
    cambiar ese número para hacerse pasar por otro usuario.
- **Archivos protegidos.** `/api/files/...` solo entrega un archivo a quien tiene sesión
  y acceso a ese material (por su línea, su región y si está publicado).
  - Si se abre un enlace sin sesión, lleva al login y después vuelve al archivo.
- **Contraseñas que ya no se pueden ver.** En el panel, el administrador pone una
  contraseña nueva o genera una, que se muestra una sola vez para pasarla al usuario.
  El historial guarda quién y cuándo, sin el valor.
- **Recuperar contraseña** ya no devuelve el enlace de recuperación en la respuesta.
- Protección contra peticiones desde otras webs (CSRF) en las escrituras hechas con la
  cookie, y cierre de sesión real en el servidor.

**Cómo se ha comprobado (en v2)**

| Prueba | Resultado |
| --- | --- |
| API sin sesión | 401 |
| Truco antiguo `?userId=1` | 401 |
| Token falsificado | 401 |
| Lista de usuarios | sin contraseñas |
| Ver contraseña | 410 (ya no existe) |
| Escritura con cookie desde otro origen | 403 |
| Distribuidor que pide un archivo de otra línea | 403 |
| Distribuidor que pide un archivo de su línea | 200 |
| Distribuidor que intenta borrar o crear | 403 |
| Login, panel, recarga y cierre de sesión en el navegador | correctos |

**Antes de llevarlo a producción**

1. Configurar el secreto `SESSION_SECRET` en el proyecto de producción.
2. Cifrar las contraseñas de producción con el mismo script.
3. Avisar de que todos tendrán que volver a iniciar sesión una vez, porque los tokens
   antiguos dejan de valer.

### 2. Miniaturas automáticas

- Al subir un material, el panel genera la miniatura en el navegador y la guarda:
  - **imágenes**: se reducen a 800 px;
  - **PDF**: primera página, con pdf.js;
  - **vídeo**: un fotograma. Prueba varios momentos del vídeo y descarta los negros;
    si todos son negros, no guarda nada.
- En **Calidad del catálogo**, un botón «Generar miniaturas» completa las que faltan.
  - Probado en v2: se crearon las 3 que faltaban (imágenes PNG, una de 137 MB).
  - Solo queda un ZIP sin miniatura, que no se puede previsualizar.
- Pendiente de comprobar en un navegador normal: la miniatura de vídeo. El navegador
  de pruebas automáticas no dibuja vídeo H.264; Chrome, Edge y Safari sí.

### 3. Descarga múltiple en ZIP y kits

- **Modo «Seleccionar»** en el catálogo: se marcan materiales y se descargan juntos en
  un ZIP que se prepara en el propio navegador.
  - Muestra el progreso.
  - Límite de 1,5 GB por ZIP.
  - Cada archivo cuenta como descarga en las estadísticas.
- **Kits**: selecciones preparadas por Marketing (p. ej. «Lanzamiento Smartker 2026»).
  - Tienen su propio enlace para compartir: `/catalog-v2?kit=…`.
  - Aparecen en el carril «Kits de marketing» y tienen su página con «Descargar kit (ZIP)».
  - Cada distribuidor ve solo los materiales del kit que le corresponden. Si no le
    corresponde ninguno, el kit no le aparece.
  - Se crean desde el panel (**Herramientas → Kits**) o desde el catálogo, con
    «Guardar como kit» sobre una selección (solo Admin/Marketing).
- Probado en v2: kit de 3 materiales → ZIP de 29 MB descargado correctamente. Un
  distribuidor no puede crear kits (403).

### 4. Favoritos en la cuenta y novedades por usuario

- **Favoritos guardados en la cuenta**, no solo en el navegador: se conservan al cambiar
  de ordenador o de móvil. Los favoritos que ya estaban en el navegador se pasan a la
  cuenta automáticamente la primera vez.
- **Carril «Nuevo desde tu última visita»**: muestra lo publicado desde la visita
  anterior de ese usuario, siempre dentro de sus líneas y regiones.
- **Resumen de novedades por email**:
  - En **Herramientas → Resumen por email** (solo Admin) se ve, para el periodo
    elegido (7, 14 o 30 días), cuántos distribuidores lo recibirían y cuántos
    materiales nuevos tendría cada uno.
  - Hay una vista previa del email, en su idioma y filtrado por sus líneas y regiones.
  - Cada usuario puede activarlo o desactivarlo en «Accesos rápidos».
  - **El envío está desactivado**: v2 tiene copia de los usuarios reales y no se envía
    nada. Activarlo (por ejemplo, un envío semanal) queda pendiente de aprobación.

### 5. Subida más rápida y calidad del catálogo

- **Subida múltiple** (Biblioteca → «Subida múltiple»): se arrastran varios archivos a la
  vez.
  - Título, línea, categoría, idioma y región se rellenan a partir del nombre del
    archivo, con una etiqueta «auto» para revisarlos antes de subir.
  - Hay valores por defecto para lo que no se detecte.
  - Cada archivo muestra su progreso y su miniatura se genera sola.
  - Ejemplo: `2026_Smartker_Flyer_Paciente_COFEPRIS_ES_V1.pdf` → línea Smartker,
    categoría Materiales comerciales, idioma Español, región LATAM.
- **Calidad del catálogo** (Herramientas): una nota de 0 a 100 y listas de lo que
  conviene corregir, cada elemento con su botón «Editar».
  - Comprueba: sin miniatura, sin línea, sin categoría, sin idioma, idioma distinto al
    del nombre del archivo, títulos repetidos, sin región, sin descripción, borradores,
    sin descargas en un año y archivos de más de 500 MB.
  - Estado actual en v2: **94/100**. Destacan 44 títulos repetidos, 32 materiales sin
    categoría y 11 cuyo idioma no coincide con el del nombre del archivo.

### Notas técnicas

- Las tablas nuevas están en `migrations/0010_v2_favorites_kits.sql`: `user_favorites`,
  `user_state`, `kits` y `kit_assets`. Solo están aplicadas en la base de v2.
- El script `scripts/sync-prod-to-v2.mjs` (resincronizar v2 desde producción) ahora
  crea estas tablas y cifra las contraseñas después de copiar. Una resincronización con
  `--reset` vacía los favoritos y kits creados en v2.
- Usuario distribuidor de prueba creado en v2: `distribuidor.demo@brandcenter-v2.test`,
  con acceso solo a la línea Pack HA 1.5 y la región EUROPE.
