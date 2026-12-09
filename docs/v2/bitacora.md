# Bitácora de mejoras — Brand Center v2

Registro de las mejoras aplicadas en la versión v2 (rama `v2`, entorno de pruebas
https://brandcenter-pbserum-v2.pages.dev). **Producción no se ha tocado**: nada de
esto está en https://brandcenter.pbserum.com hasta que se apruebe el paso a producción.

---

## 9 de diciembre de 2026 — Ayuda, alta de países y ajustes de zona

- **Ayuda en el catálogo**: botón «Ayuda» en la cabecera (y en «Accesos rápidos», o
  pulsando <kbd>?</kbd>). Abre un panel con la guía de uso por temas (buscar, filtrar,
  ver, descargar, favoritos y novedades, idioma), en español o inglés según el idioma
  elegido, los dos vídeos tutoriales que ya había y a quién escribir si no se encuentra
  algo. Los vídeos son de la versión anterior; se avisa en el propio panel.
- **Añadir un país que no está dado de alta** desde cualquier selector de países (subida,
  edición de un material, edición en lote, usuarios):
  - Al buscar un país que no existe aparece «Puedes añadirlo», con el nombre, el
    código ISO ya rellenado (sale del nombre: Groenlandia → GL, Kosovo → XK) y la
    región. «Añadir y marcar» lo da de alta y lo deja marcado.
  - Solo para quien puede gestionar la taxonomía (Admin). Si el código ya existe, avisa
    de qué país es y en qué región está.
  - En «Regiones y países» el formulario también rellena solo el código y el nombre en
    inglés al escribir el nombre en español.
- **Tu zona de un vistazo**: «Ver los N» despliega la lista completa en el mismo sitio;
  botones con su borde; las miniaturas que no cargan muestran un icono.
- En la edición en lote, marcar algo en línea, países o etiquetas sin elegir acción
  pasa a «Añadir» automáticamente.
- Los títulos de «Métricas por zona», «Calidad del catálogo» y «Regiones y países»
  tienen ya el mismo estilo que el resto de páginas.

## 8 de diciembre de 2026 — Mejoras de UX: búsqueda, edición en lote, deshacer, zona y base

Todo en v2 (https://brandcenter-pbserum-v2.pages.dev). Producción no se ha tocado.

### Catálogo (distribuidores)

- **Búsqueda sin resultados**: además de «¿Quizás querías decir…?», ahora aparecen
  hasta 8 **materiales que se parecen a la búsqueda** (los que coinciden con al menos la
  mitad de las palabras), siempre dentro de los filtros activos.
- La búsqueda también mira las **etiquetas internas** (tags) de cada material.
- Lo que ya existía y se mantiene: tolerancia a faltas, sinónimos español/inglés,
  vista rápida y descarga de varios materiales en un ZIP (botón «Seleccionar»).

### Panel de administración

- **Edición en lote** (Biblioteca → «Edición múltiple» → «Editar N»): ahora cambia a la
  vez línea (añadir, quitar o sustituir), categoría, idioma, estado (publicado o
  borrador), países y etiquetas. Antes solo cambiaba la línea.
- **Deshacer en lugar de «¿Seguro?»**:
  - Tras una edición en lote aparece un aviso con «Deshacer» durante 8 segundos, que
    deja cada material exactamente como estaba.
  - Al borrar un material desaparece al momento y se puede recuperar con «Deshacer».
    El borrado real se hace al acabar esos segundos, o al cerrar la página.
  - Lo irreversible (borrar líneas, categorías, etiquetas o usuarios) sigue pidiendo
    confirmación.
- **Calidad del catálogo**: en las listas de sin línea, sin categoría, sin idioma,
  idioma dudoso, sin países y borradores hay un botón **«Corregir los N a la vez»**,
  que abre la edición en lote con esos materiales ya elegidos.
- **Tu zona de un vistazo** (Inicio y Métricas por zona):
  - Qué distribuidores no han entrado en 30 días (o nunca), con botones para
    reenviar la invitación, verlo como ese usuario o escribirle.
  - Qué materiales nuevos (30 días) de la zona no ha descargado nadie.
  - Un area manager solo ve su zona; el admin ve toda la organización o la de un
    area manager.

### Base

- **Carga**: esqueletos en Inicio, Biblioteca y Métricas por zona mientras cargan; las
  miniaturas aparecen con un fundido según llegan; las tarjetas fuera de pantalla no se
  pintan hasta acercarse (catálogos grandes más fluidos).
- **Móvil**: botones, enlaces, menús y casillas de al menos 44 px en pantallas táctiles.
- **Contraste AA**: el gris de los textos secundarios pasa de #78818f (3,9:1) a #646d7a
  (5,2:1 sobre blanco); también los placeholders del login.
- **Teclado**: enlace «Saltar al contenido» en el admin y «Saltar a los materiales» en el
  catálogo; el aviso de «Deshacer» recibe el foco.

### Notas técnicas

- Nuevo `src/v2-bulk.ts`: `POST /api/assets/bulk-update` (devuelve una foto de
  cómo estaba todo) y `POST /api/assets/bulk-restore`. Requieren `assets.manage`.
- `GET /api/admin/zone-stats` devuelve además `asleep` y `unseen`.
- Probado en v2 con un material en borrador: cambio de idioma y países, deshacer
  (vuelve a ENG y 97 países), y borrar + deshacer sin que llegue a enviarse el borrado.

## 5 de diciembre de 2026 — Rediseño del panel de administración

Mismo lenguaje visual que el catálogo v2, todo en español.

- **Inicio**, que antes solo contaba materiales (limitados a 200) y mostraba tarjetas
  gigantes de líneas:
  - cifras reales: materiales publicados, descargas y accesos de los últimos 30 días,
    y la nota de calidad;
  - accesos rápidos: subir, subida múltiple, nuevo usuario, crear kit y buscar;
  - «Necesita atención», con acceso directo a cada problema;
  - últimos materiales y los más descargados.
- **Biblioteca reconstruida:**
  - barra de filtros fija (búsqueda, línea, categoría, tipo, estado, visibilidad y
    orden);
  - tarjetas compactas, con la descripción fuera de la tarjeta, insignias de tipo,
    borrador y privado, líneas y resumen de países;
  - vista en lista;
  - acciones discretas: el botón rojo de borrar ya no destaca;
  - muestra todos los materiales, antes estaba limitada a 200.
- **Página de edición de un material rediseñada:**
  - dos columnas: datos a la izquierda, y vista previa, archivo, estado y «Guardar» siempre
    a la vista a la derecha;
  - en español;
  - ya no ofrece las líneas desactivadas;
  - nuevo idioma «Sin idioma».
- **Búsqueda rápida** con Ctrl K (⌘K en Mac): páginas, materiales y usuarios.
- **Móvil:** menú lateral que se abre con un botón, en lugar de una tira horizontal.
- **Actividad e Informes:** fuera los degradados de colores; corregida la etiqueta de
  línea que se montaba sobre el nombre.
- **Avisos y carga:**
  - los avisos aparecen abajo en el centro, como en el catálogo, y los lectores de
    pantalla los anuncian;
  - mientras carga, una barra fina arriba en lugar de un recuadro que bloqueaba toda la
    pantalla.
- **Guía de uso reescrita** según cómo funciona ahora el panel, por tareas.
- **Unos 80 textos y mensajes pasados del inglés al español.**

**Marcas y líneas, Categorías y Etiquetas** (mismo día):

- **Líneas:**
  - tarjetas con el color o el logo de la línea, descripción y cuántos materiales y
    distribuidores tiene cada una;
  - «N materiales» abre la biblioteca ya filtrada por esa línea;
  - botones para copiar el enlace, verla en el catálogo, editar y borrar.
- **Categorías:**
  - lista ordenada con icono, nombre en español e inglés y número de materiales;
  - flechas para subir y bajar, que fijan el orden del filtro del catálogo.
- **Etiquetas:**
  - tarjetas con la etiqueta tal como se ve y cuántos materiales la llevan;
  - editor nuevo con colores sugeridos y vista previa en vivo.
- **Las tres páginas:**
  - buscador;
  - al borrar, avisa de cuántos materiales se verán afectados;
  - ventanas de edición traducidas al español.

Comprobado en navegador (escritorio y móvil):
- en líneas, categorías y etiquetas: la búsqueda, el salto a la biblioteca filtrada, las
  ventanas de edición y un cambio de orden de categorías, que se dejó como estaba;
- filtros, vista en lista, edición múltiple y búsqueda rápida con teclado;
- menú móvil;
- guardado real en la página de edición, con el título restaurado después.

---

## 4 de diciembre de 2026 (tarde) — Limpieza del catálogo y paso a producción preparado

### Limpieza del catálogo (en v2)

Script `scripts/v2-catalog-cleanup.mjs`, reversible con `--undo`. Comparando antes y
después lo que ve cada uno de los 164 distribuidores, nadie pierde ningún archivo. Hay
81 pequeñas ganancias: el material que se conserva reúne las líneas y los países de
sus copias.

- **24 grupos de duplicados unidos.** Era el mismo archivo subido varias veces, casi
  siempre una vez por línea de producto, porque el panel antiguo no permitía asignar
  varias líneas a un material.
  - Se conserva una copia con todas las líneas y países.
  - Las otras 32 pasan a borrador (ocultas, no borradas).
  - Los favoritos y los kits apuntan a la copia que queda.
- **6 títulos que se repetían con archivos distintos** se diferencian: «(UE)» /
  «(Global)», «(opción 1)» / «(opción 2)».
- **Quedan para revisar 5 casos** con el mismo título y archivos distintos sin pista en
  el nombre; probablemente son versiones antigua y nueva:
  - VELURIA Leaflet 2026 EN;
  - VELURIA Product Sheet ES y EN;
  - CELLULITE Social Media;
  - VisibleScience campaign.
- **23 materiales sin categoría la reciben** por palabras clave (ficha, catálogo,
  roll up, redes…).
- **10 idiomas corregidos** cuando el título lo dice claramente. Se excluyen los
  títulos bilingües y los doblajes, como el ucraniano.
- **Panel de calidad:**
  - solo cuenta materiales publicados;
  - «sin países» sustituye a «sin región», porque ahora es lo que decide la
    visibilidad;
  - nota: 95/100.

### Producción frente a GitHub (solo lectura)

- **Los archivos públicos de producción son idénticos a la rama `main`**, y las páginas
  que genera el servidor coinciden con su código. Lo que hay en GitHub es lo que
  funciona hoy.
- **El fallo de la subida simple también está en producción.** Hay un parche listo
  para aplicar a `main`: `docs/produccion/hotfix-subida-simple.patch`. En la práctica
  solo 4 materiales conservan la huella del fallo; los demás se corrigieron a mano en
  la página de edición.

### Paso a producción preparado

- **Fallo grave evitado.** Fusionar `v2` en `main` tal cual habría conectado
  producción a la base de datos y al almacenamiento de prueba. Ahora:
  - `wrangler.jsonc` tiene la configuración de producción y la v2 se publica con
    `wrangler.v2.jsonc`;
  - los dos workflows comprueban la base de datos antes de publicar y se paran si no
    corresponde.

  Comprobado: v2 sigue usando su propia base de datos tras el cambio.
- **Los enlaces antiguos** `/catalog`, `/brand/…` y `/category/…` llevan al catálogo
  nuevo.
- **Scripts preparados para producción:** cifrar contraseñas, clasificar y limpiar
  exigen `--production --confirm-production`, y hay una comprobación previa de solo
  lectura.
  - Producción hoy: 181 usuarios activos, 278 materiales, 184 contraseñas en texto
    plano y sin `SESSION_SECRET`.
- **Guion completo** en `docs/produccion/paso-a-produccion.md`: pasos, comprobaciones,
  vuelta atrás con el punto de restauración de D1 y texto de aviso para los
  distribuidores.
- **PR #3 en borrador** de `v2` a `main` para revisar
  (https://github.com/serendipiaagency/BrandCenterProteos/pull/3). Al estar en
  borrador, GitHub no deja fusionarla.

---

## 4 de diciembre de 2026 — Usuarios, países, roles y materiales privados

Lo que faltaba de la propuesta al cliente. Como no van a enviarnos datos, todo se ha
deducido de la propia base de datos y queda editable desde el panel.

### 1. Gestión de usuarios y equipo comercial

- **Usuarios con buscador y filtros** (Personas → Usuarios):
  - filtros por país, región, rol, area manager, idioma, línea y estado;
  - editor con nombre, email, rol, distribuidor, idioma, idiomas de los materiales,
    líneas y países.
- **Roles y permisos** (Personas → Roles y permisos):
  - crear y editar roles marcando con casillas sus 10 permisos (ver todo el
    catálogo, subir, borrar, gestionar líneas y países, ver/gestionar usuarios,
    gestionar roles, métricas, emails, ver como usuario);
  - alcance «toda la organización» o «solo sus países»;
  - el rol Administrador siempre conserva todos los permisos, para que nadie pierda el
    acceso por error.
- **Rol Area manager:**
  - sin subida ni administración;
  - solo ve y gestiona los distribuidores de sus países, sus accesos y sus métricas;
  - no puede asignar roles de equipo interno.
- **«Ver como usuario»:**
  - abre el catálogo exactamente como lo ve ese usuario, con un aviso amarillo;
  - es de solo lectura (no se puede cambiar nada ni cuenta como actividad) y dura
    como máximo una hora;
  - el area manager solo puede usarlo con distribuidores de su zona.
- **Enlaces de invitación:**
  - al crear un usuario (o con el botón de enlace) se genera un enlace de un solo uso,
    válido 7 días, para copiar, mandar por WhatsApp o por email;
  - la persona crea su contraseña y entra directamente;
  - en la base de datos solo se guarda una huella del enlace.

### 2. Materiales por país

- **Regiones y países:** 5 regiones con 119 países (Panel → Regiones y países).
  - Se puede mover un país de región y añadir países.
  - La asignación sigue cómo PBSerum etiqueta hoy a sus distribuidores. Por ejemplo,
    «Asia» incluye la antigua URSS, Irán y parte del Golfo, como en la práctica.
- **Al subir o editar un material**, el selector de países incluidos/excluidos
  sustituye a la región.
  - Marcar una región incluye todos sus países; se despliega para excluir los que no
    apliquen (p. ej. «Europa sin Suiza»).
  - «Seleccionar todo» sustituye a «GLOBAL».
  - Está en la subida simple, en la subida múltiple y en la página de edición.
- **La subida múltiple detecta el país por el nombre del archivo:** COFEPRIS o México
  → solo México; BR o Brasil → solo Brasil; Vietnam; Ucrania; y regiones.
- **Clasificación automática de los datos actuales** (`scripts/v2-classify.mjs`):
  - Se ha pasado de regiones a países en los 185 usuarios y los 277 materiales.
  - **Ningún distribuidor pierde acceso** a lo que veía; el script lo comprueba usuario
    por usuario y se para si alguien pierde algo.
  - Excepciones intencionadas, que quedan en el Excel para revisar:
    - Los folletos «BR» y las formaciones «Vietnam» pasan a verse solo en esos países.
      Antes los veía cualquier distribuidor de su región.
    - Los materiales COFEPRIS pasan a verse solo en México.
    - Un distribuidor de Rusia sin región asignada veía todo; ahora ve lo que aplica a
      Rusia.
- **Limpieza de líneas provisionales:**
  - **MÉXICO COFEPRIS** → línea real del producto (Smartker, Plus, Specific, VELURIA…)
    y solo México. Los 7 distribuidores mexicanos que no tenían esa línea pasan a ver
    los materiales de México de sus productos.
  - **Materiales Marketing LATAM** → línea real del producto y países de LATAM. Los
    folletos de Plus 5+5 también se etiquetan como Plus (casi nadie tiene la línea
    Plus 5+5).
  - **VELURIA Global** → VELURIA. Eran el mismo producto subido dos veces con dos líneas
    distintas: 54 distribuidores tenían solo una y 43 solo la otra. Ahora todos ven
    las dos copias (conviene borrar los duplicados; el panel de calidad los marca como
    títulos repetidos).
  - **RESTOR** (duplicado vacío de RESTORE) desactivada. Las líneas antiguas se
    desactivan, no se borran.
- **Excel de clasificación para revisar:** Regiones y países → «Excel de
  clasificación».
  - Tres hojas: usuarios con sus países y líneas, materiales con países incluidos y
    excluidos, y regiones y países.
  - Columnas «Revisar» y «Comentarios» para el cliente.

### 3. Materiales privados e idioma

- **Materiales privados:** al subir o editar se elige «Privado» y los usuarios
  concretos que pueden verlo (p. ej. para un congreso).
  - Nadie más lo ve, ni el material ni su archivo, salvo el equipo interno.
  - En el catálogo llevan la marca «Privado».
- **Idioma por usuario:**
  - cada usuario tiene sus idiomas de materiales (asignados según su idioma; Brasil
    también con portugués) y el catálogo los aplica por defecto;
  - el usuario puede quitarlos con un clic.
- **Materiales «sin idioma»:** 43 logos, imágenes y packshots se marcan así y se ven en
  todos los idiomas.

### 4. Métricas por area manager

- **Métricas por zona:**
  - el area manager entra directamente en ellas;
  - el administrador puede elegir cualquier area manager o ver toda la organización.
- **Qué incluyen:**
  - distribuidores y cuántos tuvieron actividad;
  - accesos, descargas y materiales vistos, con su gráfico diario;
  - los más descargados y los más vistos;
  - el desglose por país y la tabla de distribuidores con «Ver como».

### 5. Logo de PBSerum y otros

- Logo oficial de PBSerum (SVG de pbserum.com) en el catálogo, el login, el panel y la
  página de invitación.
- **Menús del panel según permisos.** El area manager solo ve «Mis distribuidores» y
  «Métricas de mi zona».
- **Fallo corregido en la subida simple:**
  - al pulsar «Subir», el panel redibujaba el formulario antes de leerlo, así que se
    perdían el título, la descripción, las líneas y la categoría;
  - el material se guardaba con el nombre del archivo y la línea por defecto;
  - probablemente también ocurre en producción.

### Cómo se ha comprobado (en v2)

| Prueba | Resultado |
| --- | --- |
| Area manager de prueba (México y Colombia) | ve solo sus 31 distribuidores; no puede subir, ver métricas globales, crear administradores ni ver como alguien de fuera de su zona |
| «Ver como» un distribuidor | ve exactamente sus materiales; cualquier cambio se rechaza |
| Material privado compartido con el distribuidor de prueba | lo ve él (también el archivo) y nadie más |
| Enlace de invitación | funciona una vez; el segundo uso se rechaza |
| Subida múltiple de «…Smartker_COFEPRIS_ES» | se guarda como Smartker, español, solo México |
| Subida simple privada | conserva título y audiencia, y genera la miniatura |

Los materiales de prueba se borraron después.

### Pendiente

- **Asignar los area managers reales:** en Usuarios, rol «Area manager» y sus países.
  Por sus regiones, candidatos posibles: Marina Tellería y Gonzalo Guglielmini (Europa)
  y Javier Rodríguez (LATAM), además de Anna Fokina, Hani Hajar y Sevinj Rustamzada.
- **Revisar con el cliente el Excel de clasificación** y los duplicados de VELURIA.
- **Paso a producción** (además de lo de la seguridad):
  - aplicar las migraciones 0011 y 0012 y el script de clasificación;
  - `users.role` de producción no se toca: el rol completo va en la tabla nueva
    `user_roles`.

### Notas técnicas

- Tablas nuevas, en `migrations/0011_v2_countries_roles.sql` y `0012_v2_user_roles.sql`:
  `regions`, `countries`, `user_countries`, `asset_countries`, `asset_audience`,
  `roles`, `user_roles`, `invitations`.
  - Columnas nuevas: `assets.visibility` y `user_state.material_languages`.
- El campo clásico `region` de los materiales se sigue rellenando a partir de los
  países, para que el código de producción y las exportaciones sigan funcionando.
- `scripts/sync-prod-to-v2.mjs` aplica estas migraciones y ejecuta la clasificación
  después de cada resincronización.
- Usuarios de prueba en v2: `am.demo@brandcenter-v2.test` (area manager) y
  `distribuidor.demo@brandcenter-v2.test`.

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
