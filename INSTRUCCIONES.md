# UniformAR — Plataforma de Catálogo y Gestión de Stock (v2)

Aplicación web estática + funciones serverless en Netlify + almacenamiento en **Netlify Blobs** (datos en `uniformar` e imágenes binarias en `uniformar-media`).

## Estructura del proyecto

- `public/index.html` + `public/css/store.css` + `public/js/store/`: Tienda pública para clientes (barra fija de talles con stock real, búsqueda multi-palabra, galería con zoom, guía de talles XS–6XL, otros colores del modelo, favoritos, carrito y consulta por WhatsApp).
- `public/admin.html` + `public/css/admin.css` + `public/js/admin/`: Panel privado de administración (Despacho Rápido en 2 toques, links por talle para WhatsApp, Stock visual rápido `−`/`+`, Anulación y Cambio de prendas, Precios masivos, Compras, Clientes y Reportes con rotación por talle y márgenes).
- `public/js/shared/`: Utilidades compartidas (`format.js`, `stock.js`, `api.js`, `ui.js`).
- `netlify/functions/`: API serverless segura. `GET /api/data` entrega solo el catálogo público activo sin costos ni datos privados; todo el panel opera vía `POST` validado con `ADMIN_PASSWORD`.

## Respaldos y migraciones automáticas

Todos los datos viven en Netlify Blobs. Las migraciones no borran información previa:
- `backup_pre_media_v1`: copia antes de extraer fotos Base64 a `uniformar-media`.
- `backup_pre_schema_v2`: copia antes de migrar productos a esquema v2 (Modelo + Color con talles directos).
- `backup_pre_size_norm_v1`: copia antes de unificar alias de talles (`XXL → 2XL`, `XXXL → 3XL`, etc.).

Para verificar el estado general del servidor y los respaldos, visitá `/api/diagnostico`.

## Variables de entorno en Netlify

- `ADMIN_PASSWORD` (obligatoria): contraseña del panel `/admin.html`.
- `BLOBS_SITE_ID` y `BLOBS_TOKEN` (opcionales): solo necesarias si Netlify Blobs automático no está disponible.
