Languages: [English](README.md) | [Türkçe](README.tr.md) | **Español** | [Deutsch](README.de.md) | [简体中文](README.zh.md) | [Français](README.fr.md) | [Italiano](README.it.md)

# Kratel (`kratel`)

> **Un libro de inventario offline-first, sin configuración y en un único ejecutable que funciona de forma nativa en cualquier sistema operativo: conecta las frágiles hojas de cálculo con los complejos sistemas ERP.**

**Kratel** se distribuye como un ejecutable autónomo de **10,1 MiB**, respaldado por un único archivo **SQLite `.db` portátil (WAL + FTS5)**. Descarga o compila un solo archivo, ejecútalo, importa una hoja de Excel/CSV (o pégala directamente con `Ctrl+V`) y empieza a escanear códigos de barras con cualquier lector USB estándar o un teléfono conectado a tu Wi-Fi local. No requiere Docker, entornos de ejecución de Python/Node, cuentas en la nube ni Internet.

| Tema claro | Tema oscuro |
| :---: | :---: |
| ![Panel de Kratel con el inventario de demostración, tema claro](docs/screenshots/dashboard.png) | ![Panel de Kratel con el inventario de demostración, tema oscuro](docs/screenshots/dashboard-dark.png) |

---

## Funciones principales

### Integridad y precisión basadas en el libro de movimientos
* **Libro inmutable de movimientos de stock:** Todos los saldos se basan en un registro `transactions` de solo anexado (`IN`, `OUT`, `TRANSFER`, `ADJUST`), con materialización atómica de `stock_levels` e historial de auditoría completo.
* **Deshacer compensatorio con un clic (`Ctrl+Z`):** Revierte errores limpiamente mediante transacciones compensatorias inmutables (`reference_tx_id`) y admite **Deshacer en lote** (`batch_id`) para kits, recuentos físicos e importaciones CSV.
* **Sin desviación de coma flotante (`Millis`):** Usa milésimas de punto fijo de 64 bits (`1000 == 1.000`) para unidades fraccionarias (`kg`, `m`, `L`), de modo que `0.1 + 0.2 == 0.3` exactamente; se sincroniza también con columnas SQLite `REAL` estándar.
* **Conciliación del libro con el stock:** Reproduce todo el registro de transacciones desde el ID `#1` para demostrar o reparar la paridad de saldos (opción CLI `--verify` o auditoría de la interfaz).

### Prioridad al teclado, lector USB y cámara móvil
* **Barra persistente de escaneo rápido (`/` o `F2`):** Siempre visible, con modos `Alt+1..5` (`Stock In`, `Stock Out`, `Lookup`, `Transfer`, `Adjust`), sonidos Web Audio y un **detector automático de ráfagas de lectores USB HID tipo teclado**.
* **Varios códigos de barras y alias de distribuidores (`item_aliases`):** Vincula códigos EAN/UPC del fabricante, referencias de proveedores (Mouser, DigiKey, LCSC) y códigos QR internos a un único artículo del catálogo.
* **Escaneo manos libres de ubicaciones y kits:** Escanea etiquetas `LOC:<CODE>` para cambiar de ubicación activa o etiquetas `KIT:<CODE>` para consumir/montar kits BOM con varias piezas.
* **Flujo para códigos desconocidos:** Al escanear un código no registrado, aparece *«¿Crear artículo?»* con el código de barras y un SKU sugerido ya completados.

### Flujos de taller y almacén sin la complejidad de un ERP
* **Ubicaciones jerárquicas:** Salas ▸ Estanterías ▸ Baldas ▸ Contenedores, con prevención de ciclos, rutas de navegación y totales de stock por subárbol.
* **Kits BOM y de reparación:** Agrupa piezas para montajes o reparaciones, consulta en tiempo real el valor `Max Buildable` y emite/monta el kit de forma atómica bajo un único `batch_id`.
* **Sesiones de recuento físico:** Escanea una estantería sin interrupciones, consulta las variaciones en tiempo real (`Expected` frente a `Counted` y el impacto en coste) y registra ajustes `ADJUST` atómicos con un clic.
* **Préstamos de herramientas y equipos de prueba:** Controla multímetros, osciloscopios y herramientas retornables (`borrower`, `due_at`, avisos de retraso) y devuélvelos al stock con un clic.
* **Alertas de lote, caducidad y calibración:** Los números de lote y las fechas de caducidad son opcionales; el panel muestra los artículos `EXPIRING_SOON` y `EXPIRED`.
* **Atributos JSON personalizados:** Guarda y filtra especificaciones técnicas arbitrarias (`voltage`, `package`, `tolerance`, `thread`) sin migraciones de esquema.

### Migración, etiquetas, copias de seguridad y modo LAN
* **Migración de CSV/Excel y pegado desde el portapapeles:** Arrastra archivos CSV/TSV (detecta automáticamente `,`, `;`, `\t` y BOM UTF-8) o pega directamente desde Excel/Google Sheets (`Ctrl+V`); asigna columnas, incluidos atributos JSON, previsualiza con una **prueba sin cambios en la base de datos** y exporta CSV UTF-8 BOM listo para Excel.
* **Etiquetas Code128, QR y PDF vectorial 1.4 en Go puro:** Generador integrado Code128-B/C y QR ISO/IEC 18004, con PDF vectoriales listos para imprimir en rollos térmicos de **50×25 mm** y **40×30 mm**, hojas **A4 3×8 (24 etiquetas)** y **US Letter 3×10 (30 etiquetas / Avery 5160)**.
* **Modo LAN para varios puestos (`--serve` / `--lan` + `--tls-auto`):** Comparte en la red Wi-Fi local con un QR para unirse; HTTPS ECDSA autofirmado opcional para la cámara móvil, PIN de operador y webhooks HMAC-SHA256 (`low_stock`, `transaction.created`).
* **Copias de seguridad en caliente:** Crea y descarga instantáneas `.db` desfragmentadas (`VACUUM INTO`) o restaura archivos `.db` con una copia de seguridad automática previa a la restauración.
* **Offline y global:** Cero solicitudes a CDN externas y 7 idiomas integrados (`en`, `tr`, `es`, `de`, `zh`, `fr`, `it`), con formato independiente de la región mediante `Intl`.

---

## Rendimiento de ingeniería verificado (`linux/amd64`, `CGO_ENABLED=0`)

| Prueba | Objetivo | Medición |
| :--- | :--- | :--- |
| **Tamaño del ejecutable único** | `< 20 MB` | **10,10 MiB** (`10.592.256` bytes) |
| **Arranque en frío de `/api/v1/health`** | `< 500 ms` | **26,1 ms** |
| **Búsqueda de texto completo FTS5 con 50.000 SKU** | `< 10 ms` | **0,326 ms** (`326,6 µs`) |
| **Escaneo rápido `OUT`, 50 mil SKU / 500 mil transacciones** | Interactivo y rápido | **2,07 ms** (`2,065 ms`) |
| **Conciliación completa del libro con 500.001 transacciones** | Paridad del 100 % | **651,06 ms** (`balanced=true`, `0` discrepancias) |

---

## Inicio rápido y compilación

### Requisitos
* Go `1.18+` (no se necesitan CGO, Node.js ni Docker).

### Compilar y ejecutar
```bash
# Compilar un único ejecutable autónomo
make build

# Iniciar Kratel con el conjunto de datos de ejemplo de taller electrónico y reparación
./kratel --demo

# O iniciar con una ruta de base de datos personalizada
./kratel --db /path/to/workshop.db
```

### Compilar para Windows, macOS, Linux y Raspberry Pi (`ARM64`)
```bash
make cross-build
```

---

## Referencia de CLI

| Opción | Predeterminado | Descripción |
| :--- | :--- | :--- |
| `--db <path>` | `kratel.db` (o `$KRATEL_DB`) | Ruta del archivo de base de datos SQLite portátil |
| `--addr <ip>` | `127.0.0.1` | Dirección de escucha HTTP |
| `--port <num>` | `8765` | Puerto de escucha HTTP (busca otro automáticamente si está ocupado y no se fija) |
| `--lan` | `false` | Enlaza con `0.0.0.0` para acceso LAN multidispositivo e imprime el QR de conexión |
| `--serve <host:port>` | `""` | Dirección de enlace personalizada (p. ej. `--serve 0.0.0.0:8765`) |
| `--tls-auto` | `false` | Genera un certificado HTTPS ECDSA P-256 en memoria para `getUserMedia` de la cámara móvil |
| `--no-browser` | `false` | No abrir automáticamente el navegador predeterminado al iniciar |
| `--demo` | `false` | Añade datos realistas de un taller electrónico y de reparación si la base de datos está vacía |
| `--verify` | `false` | Ejecuta `integrity_check` de SQLite y concilia todo el libro; después termina (`0`/`1`) |
| `--backup <file.db>` | `""` | Crea una copia instantánea SQLite en línea en `<file.db>` y termina |
| `--version` | `false` | Muestra la versión y los metadatos de compilación, y termina |

---

## Atajos de teclado

* **`/`** o **`F2`**: Enfoca la barra persistente de escaneo rápido desde cualquier vista.
* **`Alt+1` .. `Alt+5`**: Cambia el modo de escaneo (`IN`, `OUT`, `LOOKUP`, `TRANSFER`, `ADJUST`).
* **`Ctrl+Z`** / **`Cmd+Z`**: Deshace el último escaneo o movimiento notificado.
* **`Escape`**: Cierra el diálogo modal o panel de detalles activo.

---

## Endpoints REST API v1

* **Sistema y panel:** `GET /api/v1/health`, `GET /api/v1/system/info`, `GET /api/v1/dashboard`
* **Escaneo rápido y libro:** `POST /api/v1/scan`, `GET/POST /api/v1/transactions`, `GET /api/v1/transactions/{id}`, `POST /api/v1/transactions/{id}/undo`, `POST /api/v1/transactions/batch-undo`
* **Catálogo y alias:** `GET/POST /api/v1/items`, `GET /api/v1/items/lookup`, `GET/PUT/DELETE /api/v1/items/{id}`, `POST /api/v1/items/{id}/barcode`, `POST /api/v1/items/{id}/archive`, `GET/POST/DELETE /api/v1/items/{id}/aliases`, `GET /api/v1/attributes`
* **Ubicaciones y proveedores:** `GET/POST /api/v1/locations`, `GET/PUT/DELETE /api/v1/locations/{id}`, `GET /api/v1/locations/{id}/items`, `GET/POST /api/v1/suppliers`, `GET /api/v1/suppliers/reorder-list`, `GET/PUT/DELETE /api/v1/suppliers/{id}`
* **Flujos de trabajo:** `/api/v1/kits`, `/api/v1/kits/{id}/execute`, `/api/v1/audits`, `/api/v1/audits/{id}/count`, `/api/v1/audits/{id}/commit`, `/api/v1/audits/{id}/cancel`, `/api/v1/loans`, `/api/v1/loans/{id}/return`
* **CSV y etiquetas:** `POST /api/v1/csv/preview`, `POST /api/v1/csv/import`, `GET /api/v1/csv/export`, `GET /api/v1/labels/layouts`, `GET /api/v1/labels/svg`, `POST /api/v1/labels/pdf`
* **Administración:** `/api/v1/system/backups`, `/api/v1/system/backup/download`, `/api/v1/system/restore`, `/api/v1/system/reconcile`, `/api/v1/system/demo`, `/api/v1/settings`, `/api/v1/operators`, `/api/v1/webhooks`

---

## Pruebas y verificación

```bash
# Ejecutar pruebas unitarias y de integración con el detector de carreras de Go
make test-race

# Ejecutar pruebas de navegador para la configuración inicial, la importación CSV y el escaneo
make build
npm ci
npx playwright install chromium
npm run test:browser

# Ejecutar la prueba de escala de 50.000 SKU / 500.000 transacciones
make bench
```

Node.js y Playwright solo son necesarios para las pruebas de navegador; no hacen falta para compilar ni ejecutar Kratel.

---

## Licencia

Kratel es software libre bajo la **Licencia Pública General GNU v3.0 (`GPL-3.0`)**. Consulta [LICENSE](./LICENSE) para más información.
