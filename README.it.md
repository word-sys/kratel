Languages: [English](README.md) | [Türkçe](README.tr.md) | [Español](README.es.md) | [Deutsch](README.de.md) | [简体中文](README.zh.md) | [Français](README.fr.md) | **Italiano**

# Kratel (`kratel`)

> **Un registro di magazzino offline-first, senza configurazione e in un unico eseguibile, che funziona in modo nativo su qualsiasi sistema operativo e colma il divario tra fogli di calcolo fragili e sistemi ERP ingombranti.**

**Kratel** viene distribuito come un eseguibile autonomo da **10,1 MiB**, supportato da un singolo file **SQLite `.db` portatile (WAL + FTS5)**. Scarica o compila un solo binario, avvialo, importa un foglio Excel/CSV (o incollalo direttamente con `Ctrl+V`) e inizia a scansionare codici a barre con un normale lettore USB o uno smartphone collegato al Wi-Fi locale. Non servono Docker, runtime Python/Node, account cloud o Internet.

| Tema chiaro | Tema scuro |
| :---: | :---: |
| ![Dashboard Kratel con inventario dimostrativo, tema chiaro](docs/screenshots/dashboard.png) | ![Dashboard Kratel con inventario dimostrativo, tema scuro](docs/screenshots/dashboard-dark.png) |

---

## Funzionalità principali

### Integrità e precisione basate sul registro
* **Registro immutabile dei movimenti di magazzino:** Tutte le giacenze derivano da un log `transactions` a sola aggiunta (`IN`, `OUT`, `TRANSFER`, `ADJUST`), dalla materializzazione atomica di `stock_levels` e da una cronologia completa delle verifiche.
* **Annullamento compensativo con un clic (`Ctrl+Z`):** Annulla gli errori in modo pulito tramite transazioni compensative immutabili (`reference_tx_id`) e supporta l'**annullamento in batch** (`batch_id`) per kit, conteggi fisici e importazioni CSV.
* **Nessuna deriva in virgola mobile (`Millis`):** Usa millesimi in virgola fissa a 64 bit (`1000 == 1.000`) per le unità frazionarie (`kg`, `m`, `L`), così `0.1 + 0.2 == 0.3` è esatto; i dati sono sincronizzati anche con le normali colonne SQLite `REAL`.
* **Riconciliazione tra registro e giacenze:** Riproduce l'intero log delle transazioni dall'ID `#1` per verificare o riparare la corrispondenza delle giacenze (opzione CLI `--verify` o verifica nell'interfaccia).

### Progettato per tastiera, lettori USB e fotocamera mobile
* **Barra di scansione rapida persistente (`/` o `F2`):** Sempre visibile in ogni vista, con modalità `Alt+1..5` (`Stock In`, `Stock Out`, `Lookup`, `Transfer`, `Adjust`), feedback sonoro Web Audio e **rilevamento automatico delle sequenze rapide dei lettori USB HID tipo tastiera**.
* **Più codici a barre e alias dei distributori (`item_aliases`):** Collega codici EAN/UPC dei produttori, codici prodotto dei fornitori (Mouser, DigiKey, LCSC) e QR interni a un unico articolo di catalogo.
* **Scansione a mani libere di ubicazioni e kit:** Scansiona etichette `LOC:<CODE>` per cambiare l'ubicazione attiva o etichette `KIT:<CODE>` per consumare/assemblare kit BOM con più componenti.
* **Gestione dei codici a barre sconosciuti:** La scansione di un codice non registrato mostra subito *«Creare un nuovo articolo?»* con codice a barre e SKU suggerito precompilati.

### Flussi di lavoro per officine e magazzini, senza complessità ERP
* **Ubicazioni gerarchiche:** Stanze ▸ Scaffali ▸ Ripiani ▸ Contenitori, con prevenzione dei cicli, percorsi breadcrumb e totali delle scorte nei sottoalberi.
* **Kit BOM e di riparazione:** Raggruppa componenti in assemblaggi o kit di riparazione, monitora in tempo reale `Max Buildable` ed emetti/assembla kit atomicamente con un solo `batch_id`.
* **Sessioni di inventario fisico:** Scansiona continuamente uno scaffale, esamina gli scostamenti in tempo reale (`Expected` rispetto a `Counted` e impatto sui costi) e registra movimenti `ADJUST` atomici con un clic.
* **Prestiti di utensili e strumenti di test:** Tieni traccia di multimetri, oscilloscopi e utensili da restituire (`borrower`, `due_at`, avvisi di ritardo) e riportali a magazzino con un clic.
* **Avvisi per lotti, scadenze e calibrazioni:** Numeri di lotto e date di scadenza sono facoltativi; la dashboard mostra gli articoli `EXPIRING_SOON` e `EXPIRED`.
* **Attributi JSON personalizzati:** Memorizza e filtra specifiche tecniche arbitrarie (`voltage`, `package`, `tolerance`, `thread`) senza migrazioni dello schema.

### Migrazione, etichette, backup e modalità LAN
* **Migrazione CSV/Excel e incolla dagli appunti:** Trascina file CSV/TSV (rilevamento automatico di `,`, `;`, `\t` e BOM UTF-8) o incolla direttamente da Excel/Google Sheets (`Ctrl+V`); associa interattivamente le colonne, inclusi gli attributi JSON, visualizza un'anteprima con **prova senza modifiche al database** ed esporta CSV UTF-8 BOM pronti per Excel.
* **Etichette Code128, QR e PDF vettoriali 1.4 in puro Go:** Generatore integrato Code128-B/C e QR ISO/IEC 18004, con PDF vettoriali pronti per la stampa su rotoli termici **50×25 mm** e **40×30 mm**, fogli **A4 3×8 (24 etichette)** e **US Letter 3×10 (30 etichette / Avery 5160)**.
* **Modalità LAN multi-postazione (`--serve` / `--lan` + `--tls-auto`):** Condivisione sulla rete Wi-Fi locale con QR code di accesso sullo schermo; HTTPS ECDSA autofirmato facoltativo per la fotocamera mobile, PIN operatore semplici e webhook HMAC-SHA256 (`low_stock`, `transaction.created`).
* **Backup online a caldo:** Crea e scarica snapshot `.db` deframmentati (`VACUUM INTO`) o ripristina file `.db` con backup di sicurezza automatico prima del ripristino.
* **Offline e globale:** Nessuna richiesta a CDN esterni e 7 lingue integrate (`en`, `tr`, `es`, `de`, `zh`, `fr`, `it`), con formattazione indipendente dalla regione tramite `Intl`.

---

## Prestazioni ingegneristiche verificate (`linux/amd64`, `CGO_ENABLED=0`)

| Benchmark | Obiettivo | Misurazione |
| :--- | :--- | :--- |
| **Dimensione del singolo eseguibile** | `< 20 MB` | **10,10 MiB** (`10.592.256` byte) |
| **Avvio a freddo di `/api/v1/health`** | `< 500 ms` | **26,1 ms** |
| **Ricerca full-text FTS5 su 50.000 SKU** | `< 10 ms` | **0,326 ms** (`326,6 µs`) |
| **Scansione rapida `OUT`, 50k SKU / 500k transazioni** | Scansione interattiva rapida | **2,07 ms** (`2,065 ms`) |
| **Riconciliazione completa del registro, 500.001 transazioni** | Corrispondenza al 100% | **651,06 ms** (`balanced=true`, `0` discrepanze) |

---

## Avvio rapido e compilazione

### Prerequisiti
* Go `1.18+` (non servono CGO, Node.js o Docker).

### Compila ed esegui
```bash
# Compila un singolo eseguibile autonomo
make build

# Avvia Kratel con i dati dimostrativi per un'officina di elettronica e riparazioni
./kratel --demo

# Oppure avvia con un percorso database personalizzato
./kratel --db /path/to/workshop.db
```

### Cross-compilazione per Windows, macOS, Linux e Raspberry Pi (`ARM64`)
```bash
make cross-build
```

---

## Riferimento CLI

| Opzione | Predefinito | Descrizione |
| :--- | :--- | :--- |
| `--db <path>` | `kratel.db` (o `$KRATEL_DB`) | Percorso del file database SQLite portatile |
| `--addr <ip>` | `127.0.0.1` | Indirizzo di ascolto HTTP |
| `--port <num>` | `8765` | Porta HTTP (se occupata, prova automaticamente le successive se non è fissata) |
| `--lan` | `false` | Si associa a `0.0.0.0` per l'accesso LAN multi-dispositivo e stampa il QR code di accesso |
| `--serve <host:port>` | `""` | Destinazione di binding personalizzata (ad es. `--serve 0.0.0.0:8765`) |
| `--tls-auto` | `false` | Genera in memoria un certificato HTTPS ECDSA P-256 per `getUserMedia` della fotocamera mobile |
| `--no-browser` | `false` | Non apre automaticamente il browser predefinito all'avvio |
| `--demo` | `false` | Inserisce dati realistici di un'officina di elettronica e riparazioni se il database è vuoto |
| `--verify` | `false` | Esegue `integrity_check` SQLite e la riconciliazione completa del registro, quindi termina (`0`/`1`) |
| `--backup <file.db>` | `""` | Crea uno snapshot SQLite online in `<file.db>` e termina |
| `--version` | `false` | Stampa versione e metadati di compilazione, quindi termina |

---

## Scorciatoie da tastiera

* **`/`** o **`F2`**: Porta il focus sulla barra di scansione rapida persistente da qualsiasi vista.
* **`Alt+1` .. `Alt+5`**: Cambia modalità di scansione (`IN`, `OUT`, `LOOKUP`, `TRANSFER`, `ADJUST`).
* **`Ctrl+Z`** / **`Cmd+Z`**: Annulla l'ultima scansione o notifica di movimento.
* **`Escape`**: Chiude la finestra modale o il pannello dettagli attivo.

---

## Endpoint REST API v1

* **Sistema e dashboard:** `GET /api/v1/health`, `GET /api/v1/system/info`, `GET /api/v1/dashboard`
* **Scansione rapida e registro:** `POST /api/v1/scan`, `GET/POST /api/v1/transactions`, `GET /api/v1/transactions/{id}`, `POST /api/v1/transactions/{id}/undo`, `POST /api/v1/transactions/batch-undo`
* **Catalogo e alias:** `GET/POST /api/v1/items`, `GET /api/v1/items/lookup`, `GET/PUT/DELETE /api/v1/items/{id}`, `POST /api/v1/items/{id}/barcode`, `POST /api/v1/items/{id}/archive`, `GET/POST/DELETE /api/v1/items/{id}/aliases`, `GET /api/v1/attributes`
* **Ubicazioni e fornitori:** `GET/POST /api/v1/locations`, `GET/PUT/DELETE /api/v1/locations/{id}`, `GET /api/v1/locations/{id}/items`, `GET/POST /api/v1/suppliers`, `GET /api/v1/suppliers/reorder-list`, `GET/PUT/DELETE /api/v1/suppliers/{id}`
* **Flussi di lavoro:** `/api/v1/kits`, `/api/v1/kits/{id}/execute`, `/api/v1/audits`, `/api/v1/audits/{id}/count`, `/api/v1/audits/{id}/commit`, `/api/v1/audits/{id}/cancel`, `/api/v1/loans`, `/api/v1/loans/{id}/return`
* **CSV ed etichette:** `POST /api/v1/csv/preview`, `POST /api/v1/csv/import`, `GET /api/v1/csv/export`, `GET /api/v1/labels/layouts`, `GET /api/v1/labels/svg`, `POST /api/v1/labels/pdf`
* **Amministrazione:** `/api/v1/system/backups`, `/api/v1/system/backup/download`, `/api/v1/system/restore`, `/api/v1/system/reconcile`, `/api/v1/system/demo`, `/api/v1/settings`, `/api/v1/operators`, `/api/v1/webhooks`

---

## Test e verifica

```bash
# Esegui i test unitari e di integrazione con il race detector di Go
make test-race

# Esegui i test browser per configurazione iniziale, import CSV e scansione barcode
make build
npm ci
npx playwright install chromium
npm run test:browser

# Esegui il benchmark di scala da 50.000 SKU / 500.000 transazioni
make bench
```

Node.js e Playwright servono solo per i test browser; non sono necessari per compilare o eseguire Kratel.

---

## Licenza

Kratel è software libero distribuito con **GNU General Public License v3.0 (`GPL-3.0`)**. Per i dettagli, consulta [LICENSE](./LICENSE).
