Languages: [English](README.md) | [Türkçe](README.tr.md) | [Español](README.es.md) | **Deutsch** | [简体中文](README.zh.md) | [Français](README.fr.md) | [Italiano](README.it.md)

# Kratel (`kratel`)

> **Ein offlinefähiges Inventarbuch ohne Einrichtung, als einzelne ausführbare Datei und nativ auf jedem Betriebssystem lauffähig – als Verbindung zwischen fehleranfälligen Tabellen und überladenen ERP-Systemen.**

**Kratel** wird als eigenständige **10,1-MiB-Datei** ausgeliefert und verwendet eine portable **SQLite-`.db`-Datei (WAL + FTS5)**. Laden Sie eine Datei herunter oder erstellen Sie sie selbst, starten Sie sie, importieren Sie eine Excel-/CSV-Tabelle (oder fügen Sie sie direkt mit `Ctrl+V` ein) und beginnen Sie mit dem Scannen von Barcodes per USB-Scanner oder Smartphone im lokalen WLAN. Docker, Python-/Node-Laufzeitumgebungen, Cloud-Konten und Internet sind nicht erforderlich.

| Helles Design | Dunkles Design |
| :---: | :---: |
| ![Kratel-Dashboard mit Werkstatt-Beispieldaten im hellen Design](docs/screenshots/dashboard.png) | ![Kratel-Dashboard mit Werkstatt-Beispieldaten im dunklen Design](docs/screenshots/dashboard-dark.png) |

---

## Wichtigste Funktionen

### Integrität und Präzision durch ein transaktionsbasiertes Journal
* **Unveränderliches Lagerbewegungsjournal:** Alle Bestände werden aus einem nur anhängbaren `transactions`-Protokoll (`IN`, `OUT`, `TRANSFER`, `ADJUST`), einer atomaren Materialisierung von `stock_levels` und einem vollständigen Prüfverlauf abgeleitet.
* **Ein-Klick-Korrektur (`Ctrl+Z`):** Macht Fehler mithilfe unveränderlicher Ausgleichstransaktionen (`reference_tx_id`) sauber rückgängig und unterstützt **Stapel-Rückgängigmachen** (`batch_id`) für Kit-Ausführungen, Inventurzählungen und CSV-Importe.
* **Keine Gleitkommaabweichungen (`Millis`):** Verwendet 64-Bit-Festkommawerte in Tausendsteln (`1000 == 1.000`) für Bruchmengen (`kg`, `m`, `L`), sodass `0.1 + 0.2 == 0.3` exakt gilt; synchronisiert zusätzlich mit normalen SQLite-`REAL`-Spalten.
* **Abgleich von Journal und Bestand:** Spielt das gesamte Transaktionsprotokoll ab ID `#1` erneut ab, um die Übereinstimmung der Bestände nachzuweisen oder zu reparieren (`--verify`-CLI-Option oder UI-Prüfung).

### Für Tastatur, USB-Scanner und Mobilkamera optimiert
* **Permanente Schnellscan-Leiste (`/` oder `F2`):** In jeder Ansicht sichtbar; mit `Alt+1..5`-Modi (`Stock In`, `Stock Out`, `Lookup`, `Transfer`, `Adjust`), Web-Audio-Feedback und automatischer **USB-HID-Tastatur-Scanner-Erkennung**.
* **Mehrere Barcodes und Händler-Aliase (`item_aliases`):** Verknüpft Hersteller-EAN/UPC-Codes, Lieferanten-Teilenummern (Mouser, DigiKey, LCSC) und interne QR-Codes mit einem Katalogartikel.
* **Freihändiges Scannen von Lagerplätzen und Kits:** Scannen Sie `LOC:<CODE>`-Etiketten, um den aktiven Lagerplatz zu wechseln, oder `KIT:<CODE>`-Etiketten, um mehrteilige BOM-Kits zu verbrauchen oder zusammenzustellen.
* **Ablauf für unbekannte Barcodes:** Beim Scannen eines unbekannten Codes erscheint *„Neuen Artikel erstellen?“* mit vorausgefülltem Barcode und vorgeschlagener SKU.

### Werkstatt- und Lagerabläufe ohne ERP-Ballast
* **Hierarchische Lagerorte:** Räume ▸ Regale ▸ Böden ▸ Fächer, mit Zyklusvermeidung, Breadcrumb-Pfaden und Bestandsübersichten für Unterbäume.
* **BOM- und Reparatur-Kits:** Gruppieren Sie Teile in Baugruppen oder Reparaturpaketen, verfolgen Sie live `Max Buildable` und geben/montieren Sie Kits atomar unter einer `batch_id`.
* **Inventurzählungen:** Scannen Sie ein Regal fortlaufend, prüfen Sie Live-Abweichungen (`Expected` gegenüber `Counted` einschließlich Kostenauswirkung) und buchen Sie atomare `ADJUST`-Einträge mit einem Klick.
* **Ausleihe von Werkzeugen und Prüfgeräten:** Verfolgen Sie rückgabepflichtige Multimeter, Oszilloskope und Werkzeuge (`borrower`, `due_at`, Überfälligkeitswarnungen); Rückgabe in den Bestand mit einem Klick.
* **Chargen-, Ablauf- und Kalibrierungswarnungen:** Optionale Chargennummern und Ablaufdaten zeigen `EXPIRING_SOON`- und `EXPIRED`-Artikel auf dem Dashboard an.
* **Benutzerdefinierte JSON-Attribute:** Speichern und filtern Sie beliebige technische Daten (`voltage`, `package`, `tolerance`, `thread`) ohne Schemaänderungen.

### Migration, Etiketten, Sicherungen und LAN-Modus
* **CSV-/Excel-Migration und Einfügen aus der Zwischenablage:** Ziehen Sie CSV-/TSV-Dateien hinein (`,`, `;`, `\t` und UTF-8-BOM werden automatisch erkannt) oder fügen Sie Daten direkt aus Excel/Google Sheets ein (`Ctrl+V`); ordnen Sie Spalten einschließlich benutzerdefinierter JSON-Attribute zu, prüfen Sie mit einem **Dry-Run ohne Datenbankänderungen** und exportieren Sie Excel-fähige UTF-8-BOM-CSV-Dateien.
* **Code128-, QR- und Vektor-PDF-1.4-Etiketten in reinem Go:** Integrierter Code128-B/C- und ISO/IEC-18004-QR-Generator; druckfertige Vektor-PDFs für **50×25-mm**- und **40×30-mm**-Thermorollen, **A4 3×8 (24 Etiketten)** und **US Letter 3×10 (30 Etiketten / Avery 5160)**.
* **LAN-Modus für mehrere Arbeitsplätze (`--serve` / `--lan` + `--tls-auto`):** Lokale WLAN-Freigabe mit Join-QR-Code auf dem Bildschirm; optional selbstsigniertes ECDSA-HTTPS für mobile Kameras, einfache Operator-PINs und HMAC-SHA256-Webhooks (`low_stock`, `transaction.created`).
* **Online-Sicherungen:** Erstellen und laden Sie defragmentierte `.db`-Snapshots (`VACUUM INTO`) herunter oder stellen Sie `.db`-Dateien mit automatischer Sicherheitskopie vor dem Wiederherstellen wieder her.
* **Offline und global:** Keine externen CDN-Anfragen und 7 integrierte Sprachen (`en`, `tr`, `es`, `de`, `zh`, `fr`, `it`) mit regionsunabhängiger `Intl`-Formatierung.

---

## Verifizierte Leistungswerte (`linux/amd64`, `CGO_ENABLED=0`)

| Benchmark | Ziel | Gemessen |
| :--- | :--- | :--- |
| **Größe der einzelnen Binärdatei** | `< 20 MB` | **10,10 MiB** (`10.592.256` Bytes) |
| **Kaltstart von `/api/v1/health`** | `< 500 ms` | **26,1 ms** |
| **FTS5-Volltextsuche mit 50.000 SKUs** | `< 10 ms` | **0,326 ms** (`326,6 µs`) |
| **50.000 SKUs / 500.000 Transaktionen Schnellscan `OUT`** | Schnelle Interaktion | **2,07 ms** (`2,065 ms`) |
| **Vollständiger Abgleich mit 500.001 Transaktionen** | 100 % Übereinstimmung | **651,06 ms** (`balanced=true`, `0` Abweichungen) |

---

## Schnellstart und Build

### Voraussetzungen
* Go `1.18+` (kein CGO, Node.js oder Docker erforderlich).

### Erstellen und starten
```bash
# Einzelne, eigenständige ausführbare Datei erstellen
make build

# Kratel mit dem Beispieldatensatz für Elektronik- und Reparaturwerkstätten starten
./kratel --demo

# Oder mit einem benutzerdefinierten Datenbankpfad starten
./kratel --db /path/to/workshop.db
```

### Cross-Compile für Windows, macOS, Linux und Raspberry Pi (`ARM64`)
```bash
make cross-build
```

---

## CLI-Referenz

| Option | Standard | Beschreibung |
| :--- | :--- | :--- |
| `--db <path>` | `kratel.db` (oder `$KRATEL_DB`) | Pfad zur portablen SQLite-Datenbankdatei |
| `--addr <ip>` | `127.0.0.1` | HTTP-Bind-Adresse |
| `--port <num>` | `8765` | HTTP-Port (bei Belegung automatische Suche, sofern nicht fest vorgegeben) |
| `--lan` | `false` | Bindet an `0.0.0.0` für LAN-Zugriff mehrerer Geräte und gibt den Join-QR-Code aus |
| `--serve <host:port>` | `""` | Benutzerdefiniertes Bind-Ziel (z. B. `--serve 0.0.0.0:8765`) |
| `--tls-auto` | `false` | Erstellt ein ECDSA-P-256-HTTPS-Zertifikat im Speicher für `getUserMedia` der Mobilkamera |
| `--no-browser` | `false` | Öffnet beim Start nicht automatisch den Standardbrowser |
| `--demo` | `false` | Fügt realistische Elektronik- und Werkstatt-Beispieldaten hinzu, falls die DB leer ist |
| `--verify` | `false` | Führt SQLite-`integrity_check` und vollständigen Journalabgleich aus und beendet sich (`0`/`1`) |
| `--backup <file.db>` | `""` | Erstellt einen Online-SQLite-Snapshot unter `<file.db>` und beendet sich |
| `--version` | `false` | Gibt Version und Build-Metadaten aus und beendet sich |

---

## Tastenkürzel

* **`/`** oder **`F2`**: Fokussiert die permanente Schnellscan-Leiste von überall aus.
* **`Alt+1` .. `Alt+5`**: Wechselt den Schnellscan-Modus (`IN`, `OUT`, `LOOKUP`, `TRANSFER`, `ADJUST`).
* **`Ctrl+Z`** / **`Cmd+Z`**: Macht den letzten Scan oder die letzte Bewegungsbenachrichtigung rückgängig.
* **`Escape`**: Schließt den aktiven modalen Dialog oder Detailbereich.

---

## REST-API-v1-Endpunkte

* **System und Dashboard:** `GET /api/v1/health`, `GET /api/v1/system/info`, `GET /api/v1/dashboard`
* **Schnellscan und Journal:** `POST /api/v1/scan`, `GET/POST /api/v1/transactions`, `GET /api/v1/transactions/{id}`, `POST /api/v1/transactions/{id}/undo`, `POST /api/v1/transactions/batch-undo`
* **Katalog und Aliase:** `GET/POST /api/v1/items`, `GET /api/v1/items/lookup`, `GET/PUT/DELETE /api/v1/items/{id}`, `POST /api/v1/items/{id}/barcode`, `POST /api/v1/items/{id}/archive`, `GET/POST/DELETE /api/v1/items/{id}/aliases`, `GET /api/v1/attributes`
* **Lagerorte und Lieferanten:** `GET/POST /api/v1/locations`, `GET/PUT/DELETE /api/v1/locations/{id}`, `GET /api/v1/locations/{id}/items`, `GET/POST /api/v1/suppliers`, `GET /api/v1/suppliers/reorder-list`, `GET/PUT/DELETE /api/v1/suppliers/{id}`
* **Arbeitsabläufe:** `/api/v1/kits`, `/api/v1/kits/{id}/execute`, `/api/v1/audits`, `/api/v1/audits/{id}/count`, `/api/v1/audits/{id}/commit`, `/api/v1/audits/{id}/cancel`, `/api/v1/loans`, `/api/v1/loans/{id}/return`
* **CSV und Etiketten:** `POST /api/v1/csv/preview`, `POST /api/v1/csv/import`, `GET /api/v1/csv/export`, `GET /api/v1/labels/layouts`, `GET /api/v1/labels/svg`, `POST /api/v1/labels/pdf`
* **Administration:** `/api/v1/system/backups`, `/api/v1/system/backup/download`, `/api/v1/system/restore`, `/api/v1/system/reconcile`, `/api/v1/system/demo`, `/api/v1/settings`, `/api/v1/operators`, `/api/v1/webhooks`

---

## Tests und Überprüfung

```bash
# Unit- und Integrationstests mit Go-Race-Detector ausführen
make test-race

# Browser-Smoke-Tests für Einrichtung, CSV-Import und Barcode-Scan ausführen
make build
npm ci
npx playwright install chromium
npm run test:browser

# Skalierungsbenchmark mit 50.000 SKUs / 500.000 Transaktionen ausführen
make bench
```

Node.js und Playwright werden nur für Browser-Smoke-Tests benötigt, nicht zum Erstellen oder Ausführen von Kratel.

---

## Lizenz

Kratel ist freie Software unter der **GNU General Public License v3.0 (`GPL-3.0`)**. Weitere Informationen enthält [LICENSE](./LICENSE).
