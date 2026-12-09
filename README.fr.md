Languages: [English](README.md) | [Türkçe](README.tr.md) | [Español](README.es.md) | [Deutsch](README.de.md) | [简体中文](README.zh.md) | **Français** | [Italiano](README.it.md)

# Kratel (`kratel`)

> **Un registre d'inventaire hors ligne, sans configuration et distribué dans un seul exécutable, fonctionnant nativement sur tous les systèmes d'exploitation et faisant le lien entre les feuilles de calcul fragiles et les ERP trop complexes.**

**Kratel** est livré sous la forme d'un exécutable autonome de **10,1 Mio**, reposant sur un unique fichier **SQLite `.db` portable (WAL + FTS5)**. Téléchargez ou compilez un seul binaire, lancez-le, importez une feuille Excel/CSV (ou collez-la directement avec `Ctrl+V`), puis scannez des codes-barres avec un lecteur USB standard ou un smartphone sur votre Wi-Fi local. Docker, environnements Python/Node, comptes cloud et connexion Internet ne sont pas nécessaires.

| Thème clair | Thème sombre |
| :---: | :---: |
| ![Tableau de bord Kratel avec l'inventaire de démonstration, thème clair](docs/screenshots/dashboard.png) | ![Tableau de bord Kratel avec l'inventaire de démonstration, thème sombre](docs/screenshots/dashboard-dark.png) |

---

## Fonctionnalités principales

### Intégrité et précision fondées sur le registre
* **Registre immuable des mouvements de stock :** Tous les soldes proviennent d'un journal `transactions` en ajout uniquement (`IN`, `OUT`, `TRANSFER`, `ADJUST`), d'une matérialisation atomique de `stock_levels` et d'un historique d'audit complet.
* **Annulation compensatoire en un clic (`Ctrl+Z`) :** Annule proprement les erreurs à l'aide de transactions compensatoires immuables (`reference_tx_id`) et permet l'**annulation par lot** (`batch_id`) pour les kits, inventaires et imports CSV.
* **Aucune dérive en virgule flottante (`Millis`) :** Utilise des millièmes en virgule fixe sur 64 bits (`1000 == 1.000`) pour les unités fractionnaires (`kg`, `m`, `L`), garantissant que `0.1 + 0.2 == 0.3` exactement, avec synchronisation des colonnes SQLite `REAL` standard.
* **Rapprochement du registre et du stock :** Rejoue l'intégralité du journal à partir de la transaction `#1` pour vérifier ou réparer la concordance des soldes (option CLI `--verify` ou auditeur de l'interface).

### Pensé pour le clavier, les lecteurs USB et les caméras mobiles
* **Barre de scan rapide persistante (`/` ou `F2`) :** Toujours visible, avec les modes `Alt+1..5` (`Stock In`, `Stock Out`, `Lookup`, `Transfer`, `Adjust`), des sons Web Audio et un **détecteur automatique des rafales des lecteurs USB HID clavier**.
* **Codes-barres multiples et alias distributeurs (`item_aliases`) :** Associe les EAN/UPC des fabricants, références fournisseurs (Mouser, DigiKey, LCSC) et QR codes internes à un seul article du catalogue.
* **Scan mains libres des bacs et kits :** Scannez les étiquettes `LOC:<CODE>` pour changer de bac actif, ou les étiquettes `KIT:<CODE>` pour consommer/assembler des kits BOM à plusieurs composants.
* **Gestion des codes-barres inconnus :** Le scan d'un code non enregistré affiche immédiatement *« Créer un nouvel article ? »* avec le code et un SKU suggéré préremplis.

### Flux d'atelier et d'entrepôt sans lourdeur ERP
* **Emplacements hiérarchiques :** Pièces ▸ Rayonnages ▸ Étagères ▸ Bacs, avec prévention des cycles, chemins de navigation et totaux de stock des sous-arbres.
* **Kits BOM et de réparation :** Regroupez des pièces en assemblages ou kits de réparation, suivez en direct la valeur `Max Buildable` et émettez/assemblez de façon atomique sous un unique `batch_id`.
* **Sessions d'inventaire physique :** Scannez continuellement une étagère, examinez les écarts en direct (`Expected` par rapport à `Counted` et impact sur le coût) et validez des écritures `ADJUST` atomiques en un clic.
* **Prêts d'outils et d'équipements de test :** Suivez les multimètres, oscilloscopes et outils à retourner (`borrower`, `due_at`, alertes de retard) et remettez-les en stock en un clic.
* **Alertes de lot, d'expiration et d'étalonnage :** Les numéros de lot et dates d'expiration sont facultatifs ; le tableau de bord signale les articles `EXPIRING_SOON` et `EXPIRED`.
* **Attributs JSON personnalisés :** Stockez et filtrez des spécifications techniques arbitraires (`voltage`, `package`, `tolerance`, `thread`) sans migration de schéma.

### Migration, étiquettes, sauvegardes et mode LAN
* **Migration CSV/Excel et collage depuis le presse-papiers :** Déposez des fichiers CSV/TSV (détection automatique de `,`, `;`, `\t` et du BOM UTF-8) ou collez directement depuis Excel/Google Sheets (`Ctrl+V`) ; associez les colonnes, y compris les attributs JSON personnalisés, prévisualisez avec un **essai sans modification de la base** et exportez des CSV UTF-8 BOM compatibles Excel.
* **Étiquettes Code128, QR et PDF vectoriel 1.4 en Go pur :** Générateurs Code128-B/C et QR ISO/IEC 18004 intégrés, exportant des PDF vectoriels prêts à imprimer pour rouleaux thermiques **50×25 mm** et **40×30 mm**, feuilles **A4 3×8 (24 étiquettes)** et **US Letter 3×10 (30 étiquettes / Avery 5160)**.
* **Mode LAN multi-postes (`--serve` / `--lan` + `--tls-auto`) :** Partage sur le Wi-Fi local avec QR code de connexion à l'écran ; HTTPS ECDSA autosigné facultatif pour le scan par caméra mobile, codes PIN opérateur légers et webhooks HMAC-SHA256 (`low_stock`, `transaction.created`).
* **Sauvegardes à chaud en ligne :** Créez et téléchargez des instantanés `.db` défragmentés (`VACUUM INTO`) ou restaurez des fichiers `.db` avec sauvegarde de sécurité automatique avant restauration.
* **Hors ligne et international :** Aucune requête vers un CDN externe et 7 langues intégrées (`en`, `tr`, `es`, `de`, `zh`, `fr`, `it`), avec formatage indépendant de la région via `Intl`.

---

## Performances d'ingénierie vérifiées (`linux/amd64`, `CGO_ENABLED=0`)

| Mesure | Cible | Résultat |
| :--- | :--- | :--- |
| **Taille de l'exécutable unique** | `< 20 MB` | **10,10 Mio** (`10 592 256` octets) |
| **Démarrage à froid de `/api/v1/health`** | `< 500 ms` | **26,1 ms** |
| **Recherche plein texte FTS5 sur 50 000 SKU** | `< 10 ms` | **0,326 ms** (`326,6 µs`) |
| **Scan rapide `OUT`, 50k SKU / 500k transactions** | Scan interactif rapide | **2,07 ms** (`2,065 ms`) |
| **Rapprochement complet du registre, 500 001 transactions** | Concordance à 100 % | **651,06 ms** (`balanced=true`, `0` divergence) |

---

## Démarrage rapide et compilation

### Prérequis
* Go `1.18+` (CGO, Node.js et Docker ne sont pas nécessaires).

### Compiler et lancer
```bash
# Compiler un exécutable autonome unique
make build

# Lancer Kratel avec le jeu de données d'exemple d'atelier électronique et réparation
./kratel --demo

# Ou lancer avec un chemin de base de données personnalisé
./kratel --db /path/to/workshop.db
```

### Compilation croisée pour Windows, macOS, Linux et Raspberry Pi (`ARM64`)
```bash
make cross-build
```

---

## Référence CLI

| Option | Valeur par défaut | Description |
| :--- | :--- | :--- |
| `--db <path>` | `kratel.db` (ou `$KRATEL_DB`) | Chemin du fichier de base SQLite portable |
| `--addr <ip>` | `127.0.0.1` | Adresse d'écoute HTTP |
| `--port <num>` | `8765` | Port d'écoute HTTP (essaie automatiquement les ports suivants s'il est occupé et non imposé) |
| `--lan` | `false` | Écoute sur `0.0.0.0` pour l'accès LAN multi-appareils et affiche le QR code de connexion |
| `--serve <host:port>` | `""` | Adresse d'écoute personnalisée (ex. `--serve 0.0.0.0:8765`) |
| `--tls-auto` | `false` | Génère en mémoire un certificat HTTPS ECDSA P-256 pour `getUserMedia` de la caméra mobile |
| `--no-browser` | `false` | Ne lance pas automatiquement le navigateur par défaut au démarrage |
| `--demo` | `false` | Ajoute le jeu réaliste de démonstration atelier électronique et réparation si la base est vide |
| `--verify` | `false` | Exécute `integrity_check` de SQLite et le rapprochement complet du registre, puis quitte (`0`/`1`) |
| `--backup <file.db>` | `""` | Crée un instantané SQLite en ligne dans `<file.db>`, puis quitte |
| `--version` | `false` | Affiche la version et les métadonnées de compilation, puis quitte |

---

## Raccourcis clavier

* **`/`** ou **`F2`** : Place le focus sur la barre de scan rapide persistante depuis n'importe quelle vue.
* **`Alt+1` .. `Alt+5`** : Change le mode de scan (`IN`, `OUT`, `LOOKUP`, `TRANSFER`, `ADJUST`).
* **`Ctrl+Z`** / **`Cmd+Z`** : Annule le dernier scan ou mouvement affiché.
* **`Escape`** : Ferme la boîte de dialogue modale ou le panneau de détails actif.

---

## Endpoints REST API v1

* **Système et tableau de bord :** `GET /api/v1/health`, `GET /api/v1/system/info`, `GET /api/v1/dashboard`
* **Scan rapide et registre :** `POST /api/v1/scan`, `GET/POST /api/v1/transactions`, `GET /api/v1/transactions/{id}`, `POST /api/v1/transactions/{id}/undo`, `POST /api/v1/transactions/batch-undo`
* **Catalogue et alias :** `GET/POST /api/v1/items`, `GET /api/v1/items/lookup`, `GET/PUT/DELETE /api/v1/items/{id}`, `POST /api/v1/items/{id}/barcode`, `POST /api/v1/items/{id}/archive`, `GET/POST/DELETE /api/v1/items/{id}/aliases`, `GET /api/v1/attributes`
* **Emplacements et fournisseurs :** `GET/POST /api/v1/locations`, `GET/PUT/DELETE /api/v1/locations/{id}`, `GET /api/v1/locations/{id}/items`, `GET/POST /api/v1/suppliers`, `GET /api/v1/suppliers/reorder-list`, `GET/PUT/DELETE /api/v1/suppliers/{id}`
* **Flux de travail :** `/api/v1/kits`, `/api/v1/kits/{id}/execute`, `/api/v1/audits`, `/api/v1/audits/{id}/count`, `/api/v1/audits/{id}/commit`, `/api/v1/audits/{id}/cancel`, `/api/v1/loans`, `/api/v1/loans/{id}/return`
* **CSV et étiquettes :** `POST /api/v1/csv/preview`, `POST /api/v1/csv/import`, `GET /api/v1/csv/export`, `GET /api/v1/labels/layouts`, `GET /api/v1/labels/svg`, `POST /api/v1/labels/pdf`
* **Administration :** `/api/v1/system/backups`, `/api/v1/system/backup/download`, `/api/v1/system/restore`, `/api/v1/system/reconcile`, `/api/v1/system/demo`, `/api/v1/settings`, `/api/v1/operators`, `/api/v1/webhooks`

---

## Tests et vérification

```bash
# Exécuter les tests unitaires et d'intégration avec le détecteur de courses de Go
make test-race

# Exécuter les tests de navigateur pour l'installation, l'import CSV et le scan de codes-barres
make build
npm ci
npx playwright install chromium
npm run test:browser

# Exécuter le benchmark à l'échelle de 50 000 SKU / 500 000 transactions
make bench
```

Node.js et Playwright ne sont nécessaires que pour les tests de navigateur ; ils ne sont pas requis pour compiler ou exécuter Kratel.

---

## Licence

Kratel est un logiciel libre sous **GNU General Public License v3.0 (`GPL-3.0`)**. Consultez [LICENSE](./LICENSE) pour plus de détails.
