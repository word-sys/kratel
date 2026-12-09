Languages: **English** | [Türkçe](README.tr.md) | [Español](README.es.md) | [Deutsch](README.de.md) | [简体中文](README.zh.md) | [Français](README.fr.md) | [Italiano](README.it.md)

# Kratel (`kratel`)

> **A zero-setup, offline-first, single-binary inventory ledger that runs natively on any operating system—bridging the gap between fragile spreadsheets and bloated ERP stacks.**

**Kratel** ships as a single self-contained **10.1 MiB executable** backed by a single portable **SQLite `.db` file (WAL + FTS5)**. Download or build one binary, launch it, import an Excel/CSV spreadsheet (or paste directly with `Ctrl+V`), and start scanning barcodes with any standard USB scanner or smartphone on your local Wi-Fi—no Docker, no Python/Node runtimes, no cloud accounts, and no internet required.

| Light theme | Dark theme |
| :---: | :---: |
| ![Kratel dashboard in light theme](docs/screenshots/dashboard.png) | ![Kratel dashboard in dark theme](docs/screenshots/dashboard-dark.png) |

---

## Key Capabilities

### Ledger-First Integrity & Precision
* **Immutable Stock Movement Ledger:** All stock balances are driven by an append-only `transactions` log (`IN`, `OUT`, `TRANSFER`, `ADJUST`) with atomic `stock_levels` materialization and full audit history.
* **One-Click Compensating Undo (`Ctrl+Z`):** Reverses mistakes cleanly via immutable compensating transactions (`reference_tx_id`) and supports **Batch Undo** (`batch_id`) for kit executions, cycle-count commits, and CSV imports.
* **Zero Floating-Point Drift (`Millis`):** Uses 64-bit fixed-point thousandths (`1000 == 1.000`) for fractional units (`kg`, `m`, `L`) so `0.1 + 0.2 == 0.3` exactly, synchronized alongside standard SQLite `REAL` columns.
* **Ledger-to-Stock Reconciliation:** Replays the entire transaction log from ID `#1` to prove or repair 100% balance parity (`--verify` CLI flag or UI auditor).

### Keyboard, USB Scanner & Mobile Camera First
* **Persistent Quick-Scan Bar (`/` or `F2`):** Always visible across every view with `Alt+1..5` mode pills (`Stock In`, `Stock Out`, `Lookup`, `Transfer`, `Adjust`), Web Audio feedback chimes, and an automatic **USB HID Keyboard-Wedge Burst Detector**.
* **Multi-Barcode & Distributor Aliases (`item_aliases`):** Link manufacturer EAN/UPC codes, supplier part numbers (Mouser, DigiKey, LCSC), and internal QR codes to a single catalog item.
* **Hands-Free Bin & Kit Scanning:** Scan `LOC:<CODE>` stickers to switch active bins, or scan `KIT:<CODE>` labels to consume/assemble multi-part BOM bundles.
* **Unknown Barcode Workflow:** Scanning an unregistered code immediately prompts *"Create New Item?"* with the barcode and a suggested SKU pre-filled.

### Workshop & Warehouse Workflows (Without ERP Bloat)
* **Hierarchical Locations:** Rooms ▸ Racks ▸ Shelves ▸ Bins with cycle prevention, breadcrumb paths, and subtree stock rollups.
* **BOM & Repair Kits:** Group parts into assemblies or repair bundles, track live `Max Buildable` counts, and issue/assemble atomically under one `batch_id`.
* **Physical Cycle-Count Sessions:** Scan a shelf continuously, inspect live variances (`Expected` vs `Counted` vs cost impact), and commit atomic `ADJUST` entries in one click.
* **Tool & Test-Gear Check-Out Loans:** Track returnable multimeters, oscilloscopes, and tools (`borrower`, `due_at`, overdue alerts) with 1-click return to stock.
* **Lot & Expiry / Calibration Alerts:** Optional lot numbers and expiration dates surfacing `EXPIRING_SOON` and `EXPIRED` items on the dashboard.
* **Custom JSON Attributes:** Store and filter arbitrary technical specs (`voltage`, `package`, `tolerance`, `thread`) without schema migrations.

### Migration, Labels, Backup & LAN Mode
* **CSV / Excel & Clipboard Paste Migration:** Drag-and-drop CSV/TSV files (auto-detecting `,`, `;`, `\t`, and UTF-8 BOM) or paste directly from Excel/Google Sheets (`Ctrl+V`), map columns interactively (including custom JSON attributes), preview with a **zero-mutation Dry-Run**, and export Excel-ready UTF-8 BOM CSVs.
* **Pure-Go Code128, QR & Vector PDF 1.4 Labels:** Built-in Code128-B/C and ISO/IEC 18004 QR generator exporting print-ready vector PDFs for **50×25mm** & **40×30mm** thermal rolls, **A4 3×8 (24-up)**, and **US Letter 3×10 (30-up / Avery 5160)** sheets.
* **LAN Multi-Counter Mode (`--serve` / `--lan` + `--tls-auto`):** Share locally over Wi-Fi with an on-screen Join QR code, optional self-signed ECDSA HTTPS for mobile camera scanning, lightweight operator PINs, and HMAC-SHA256 webhooks (`low_stock`, `transaction.created`).
* **Online Hot Backups:** Create and download defragmented `.db` snapshots (`VACUUM INTO`) or restore from `.db` uploads with automatic pre-restore safety backups.
* **Offline & Global:** Zero external CDN requests and 7 built-in languages (`en`, `tr`, `es`, `de`, `zh`, `fr`, `it`) with `Intl` region-agnostic formatting.

---

## Verified Engineering Benchmarks (`linux/amd64`, `CGO_ENABLED=0`)

| Benchmark | Target | Measured |
| :--- | :--- | :--- |
| **Single Binary Size** | `< 20 MB` | **10.10 MiB** (`10,592,256` bytes) |
| **Cold Start to `/api/v1/health`** | `< 500 ms` | **26.1 ms** |
| **50,000-SKU FTS5 Full-Text Search** | `< 10 ms` | **0.326 ms** (`326.6 µs`) |
| **50k-SKU / 500k-Tx Quick-Scan `OUT`** | Fast interactive scan | **2.07 ms** (`2.065 ms`) |
| **500,001-Tx Full Ledger Reconciliation** | 100% parity | **651.06 ms** (`balanced=true`, `0` mismatches) |

---

## Quickstart & Build

### Prerequisites
* Go `1.18+` (no CGO, no Node.js, no Docker required).

### Build & Run
```bash
# Build single self-contained executable
make build

# Launch Kratel with sample Electronics & Repair Workshop dataset
./kratel --demo

# Or launch with a custom database path
./kratel --db /path/to/workshop.db
```

### Cross-Compile for Windows, macOS, Linux & Raspberry Pi (`ARM64`)
```bash
make cross-build
```

---

## CLI Reference

| Flag | Default | Description |
| :--- | :--- | :--- |
| `--db <path>` | `kratel.db` (or `$KRATEL_DB`) | Portable SQLite database file path |
| `--addr <ip>` | `127.0.0.1` | HTTP listen address |
| `--port <num>` | `8765` | HTTP listen port (auto-probes if busy when not pinned) |
| `--lan` | `false` | Bind to `0.0.0.0` for LAN multi-device access + print Join QR |
| `--serve <host:port>` | `""` | Custom bind target (e.g. `--serve 0.0.0.0:8765`) |
| `--tls-auto` | `false` | Generate in-memory ECDSA P-256 HTTPS cert for mobile camera `getUserMedia` |
| `--no-browser` | `false` | Suppress automatic default browser launch |
| `--demo` | `false` | Seed realistic Electronics & Repair Workshop demo dataset if DB is empty |
| `--verify` | `false` | Run SQLite `integrity_check` + full ledger reconciliation and exit (`0`/`1`) |
| `--backup <file.db>` | `""` | Create a clean online SQLite snapshot at `<file.db>` and exit |
| `--version` | `false` | Print version, build metadata, and exit |

---

## Keyboard Shortcuts

* **`/`** or **`F2`**: Focus the Persistent Quick-Scan Bar from anywhere.
* **`Alt+1` .. `Alt+5`**: Switch Quick-Scan mode (`IN`, `OUT`, `LOOKUP`, `TRANSFER`, `ADJUST`).
* **`Ctrl+Z`** / **`Cmd+Z`**: Undo the most recent scan or movement toast.
* **`Escape`**: Close active modal dialog or detail drawer.

---

## REST API v1 Endpoints

* **System & Dashboard:** `GET /api/v1/health`, `GET /api/v1/system/info`, `GET /api/v1/dashboard`
* **Quick-Scan & Ledger:** `POST /api/v1/scan`, `GET/POST /api/v1/transactions`, `GET /api/v1/transactions/{id}`, `POST /api/v1/transactions/{id}/undo`, `POST /api/v1/transactions/batch-undo`
* **Catalog & Aliases:** `GET/POST /api/v1/items`, `GET /api/v1/items/lookup`, `GET/PUT/DELETE /api/v1/items/{id}`, `POST /api/v1/items/{id}/barcode`, `POST /api/v1/items/{id}/archive`, `GET/POST/DELETE /api/v1/items/{id}/aliases`, `GET /api/v1/attributes`
* **Locations & Suppliers:** `GET/POST /api/v1/locations`, `GET/PUT/DELETE /api/v1/locations/{id}`, `GET /api/v1/locations/{id}/items`, `GET/POST /api/v1/suppliers`, `GET /api/v1/suppliers/reorder-list`, `GET/PUT/DELETE /api/v1/suppliers/{id}`
* **Workflows:** `/api/v1/kits`, `/api/v1/kits/{id}/execute`, `/api/v1/audits`, `/api/v1/audits/{id}/count`, `/api/v1/audits/{id}/commit`, `/api/v1/audits/{id}/cancel`, `/api/v1/loans`, `/api/v1/loans/{id}/return`
* **CSV & Labels:** `POST /api/v1/csv/preview`, `POST /api/v1/csv/import`, `GET /api/v1/csv/export`, `GET /api/v1/labels/layouts`, `GET /api/v1/labels/svg`, `POST /api/v1/labels/pdf`
* **Admin:** `/api/v1/system/backups`, `/api/v1/system/backup/download`, `/api/v1/system/restore`, `/api/v1/system/reconcile`, `/api/v1/system/demo`, `/api/v1/settings`, `/api/v1/operators`, `/api/v1/webhooks`

---

## Testing & Verification

```bash
# Run unit & integration tests with Go race detector
make test-race

# Run browser smoke tests for onboarding, CSV import, and barcode scanning
make build
npm ci
npx playwright install chromium
npm run test:browser

# Run 50,000-SKU / 500,000-transaction scale benchmark
make bench
```

Node.js and Playwright are needed only for browser smoke tests; they are not required to build or run Kratel.

---

## License

Kratel is free software licensed under the **GNU General Public License v3.0 (`GPL-3.0`)**. See [LICENSE](./LICENSE) for full details.
