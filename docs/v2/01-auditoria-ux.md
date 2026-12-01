# Auditoría UX — Brand Center PBSerum (estado a 01/12/2026)

Base: código real en `main` (producción, `brandcenter.pbserum.com`), no una captura antigua.

## Catálogo (distribuidor)

### Qué funciona
- Filtros por marca/línea de producto y por categoría (tipo de material), ambos multi-selección.
- Bloque "Últimas actualizaciones" en portada.
- Selector de idioma ES/EN (aunque el filtrado por idioma del propio contenido no existe — ver Pendientes del Sheet, fila 17).
- Enlaces para compartir: por asset individual, por categoría (`/category/:nombre`) y por marca (`/brand/:nombre`).
- Descarga y vista previa (con icono oculto cuando el tipo de archivo no se puede previsualizar).

### Qué falla o falta, con el detalle exacto
1. **No hay buscador.** No existe ninguna caja de texto para buscar materiales por nombre en el catálogo público — solo se puede llegar a un material filtrando por marca/categoría y escaneando visualmente. El admin sí tiene buscador (lo añadí yo en noviembre), el catálogo del distribuidor no.
2. **Dos paneles separados para filtrar, dos decisiones antes de ver nada.** Hoy "Product Lines" y "Assets Category" son dos secciones independientes y colapsables en la barra lateral (las diseñé yo mismo hace meses, con badges y contador). El usuario tiene que abrir y marcar en las dos por separado — es exactamente lo que el Sheet pide unificar en la fila 19 ("sin tener que seleccionar dos cosas").
3. **Sin paginación.** El API devuelve hasta 200 assets de una sola vez; con catálogos grandes esto es una carga inicial pesada y un scroll interminable, no una lista manejable.
4. **Sin favoritos ni colecciones.** No existe ningún mecanismo de guardar/marcar materiales para volver a ellos.
5. **Ficha de material == página de descarga, sin más contexto.** `/asset/:id` muestra el archivo y poco más; no hay materiales relacionados, ni variantes de idioma del mismo material, ni metadatos enriquecidos.
6. **El filtro de idioma no filtra nada.** El usuario puede estar en "ES" y seguir viendo materiales en inglés mezclados — confirmado en código, no en el Sheet.
7. **Transiciones abruptas.** Los cambios de filtro recargan el DOM entero (innerHTML completo) sin transición; no hay skeletons mientras carga — se ve un parpadeo en blanco.
8. **Iconografía inconsistente.** Mezcla de Font Awesome genérico sin un criterio visual propio por tipo de material (coincide con la fila 22 del Sheet).
9. **Accesibilidad no auditada**: sin revisión de contraste, foco de teclado, ni `aria-*` en los filtros/tarjetas.

## Panel de administración

### Qué funciona
- Gestión de usuarios con roles, marcas y regiones asignables; alta/baja; exportación a Excel.
- Subida de archivos grandes (multipart hasta varios GB) — lo reforcé yo en agosto tras el bug del 413.
- Multi-línea por asset (una marca primaria + líneas secundarias vía `asset_brands`), ya corregido en los dos sitios donde fallaba (lo hice esta sesión).
- Pestaña Informes: KPIs, gráficos (Chart.js), exportación a Excel con desglose por activo, usuario y descarga individual.
- Buscador y filtros (nombre/ID, categoría, tipo de archivo) en la biblioteca de assets — lo añadí yo en noviembre.

### Qué falla o falta
1. **Sin buscador ni filtros en Gestión de Usuarios** — con 171 usuarios activos hoy, encontrar uno concreto es scroll puro. Confirma la fila 3 del Sheet.
2. **Subida de material con muchos pasos manuales**: marca(s), categoría, región, idioma, regulatorio... todo en un único formulario largo, sin agrupar por relevancia ni rellenar nada por defecto salvo lo mínimo.
3. **Sin papelera**: borrar un asset o un usuario es inmediato y permanente (`DELETE` directo en SQL) — no hay confirmación reforzada, ni posibilidad de deshacer.
4. **Sin versionado de archivo**: al "reemplazar archivo" el enlace cambia (nuevo `filename` con timestamp), así que cualquier enlace ya compartido para ese material deja de servir el contenido nuevo — y si el reemplazo falla a medias, no hay forma de volver atrás desde la UI.
5. **Panel monolítico**: `app.js` son ~5.000 líneas en un único archivo, sin componentes, todo con `innerHTML` manual. Funciona, pero cualquier cambio de UI es quirúrgico y frágil — un redise o completo es también la oportunidad de modularizarlo.

## Riesgos de arquitectura para el rediseño (no son bugs, son condicionantes)

- **Backend monolítico**: `src/index.tsx` tiene 4.596 líneas en un único archivo (todas las rutas, toda la lógica). No bloquea el rediseño del front, pero si en diciembre también se toca lógica de servidor (roles, países, privados), el archivo va a crecer aún más sin una estructura modular. Fuera de alcance para diciembre, lo apunto para después.
- **Sin componentes ni build de CSS**: todo el HTML se genera con template strings JS y el CSS es un único archivo plano por página (`catalog.css`, `styles.css`). El sistema de diseño (tokens) tiene que convivir con este patrón — no hay React/Vue ni un bundler de componentes. Lo asumo como restricción real para diciembre (no hay tiempo de meter un framework nuevo), y lo compenso con una capa de tokens CSS + convenciones de nomenclatura consistentes.
- **Paleta de color inexistente como tal**: tanto `catalog.css` como `styles.css` definen `--primary-blue`/`--corporate-blue: #002f56` pero el resto son alias del mismo azul (`--accent-cyan: #002f56` es literalmente el mismo color) — no hay una paleta real con estados (hover, disabled, error, éxito) ni escala de grises consistente entre las dos hojas de estilo. Esto es lo primero que resuelve el sistema de tokens.

## Prioridad para diciembre (con lo anterior como base)

Siguiendo lo que pide el Sheet (fila 18-23) y tu instrucción de empezar por aquí:
1. Sistema de tokens (color, tipografía, espaciado, radios) — unificado entre catálogo y admin.
2. Panel de filtros único (categoría + línea + tipo, con contador) sustituyendo los dos paneles actuales.
3. Tarjeta de asset rediseñada + ficha de material.
4. Buscador destacado en el catálogo (hoy no existe).
5. Favoritos.
6. Transiciones, skeletons, carga progresiva.
7. Iconografía propia.
8. Logo PBSerum + revisión responsive — pendiente de que me paséis el logo/guía de marca vigente.
