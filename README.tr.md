Languages: [English](README.md) | **Türkçe** | [Español](README.es.md) | [Deutsch](README.de.md) | [简体中文](README.zh.md) | [Français](README.fr.md) | [Italiano](README.it.md)

# Kratel (`kratel`)

> **Her işletim sisteminde yerel olarak çalışan; kırılgan elektronik tablolar ile hantal ERP sistemleri arasındaki boşluğu dolduran, kurulum gerektirmeyen, çevrimdışı öncelikli, tek çalıştırılabilir dosyalı bir envanter defteri.**

**Kratel**, tek bir taşınabilir **SQLite `.db` dosyası (WAL + FTS5)** tarafından desteklenen, kendi içinde her şeyi barındıran **10,1 MiB** boyutunda tek bir çalıştırılabilir dosya olarak dağıtılır. Tek bir dosya indirip veya derleyip çalıştırın; Excel/CSV tablosu içe aktarın (ya da `Ctrl+V` ile doğrudan yapıştırın) ve standart USB barkod okuyucularıyla veya yerel Wi-Fi'niz üzerinden akıllı telefonla barkod taramaya başlayın. Docker, Python/Node çalışma zamanı, bulut hesabı veya internet gerekmez.

| Açık tema | Koyu tema |
| :---: | :---: |
| ![Atölye örnek envanteriyle Kratel panosu, açık tema](docs/screenshots/dashboard.png) | ![Atölye örnek envanteriyle Kratel panosu, koyu tema](docs/screenshots/dashboard-dark.png) |

---

## Temel Özellikler

### Önce Defter: Bütünlük ve Hassasiyet
* **Değiştirilemez Stok Hareket Defteri:** Tüm stok bakiyeleri, yalnızca ekleme yapılan `transactions` günlüğüne (`IN`, `OUT`, `TRANSFER`, `ADJUST`), atomik `stock_levels` güncellemesine ve tam denetim geçmişine dayanır.
* **Tek Tıkla Telafi Edici Geri Alma (`Ctrl+Z`):** Hataları değiştirilemez telafi işlemleriyle (`reference_tx_id`) düzgünce geri alır; kit çalıştırmaları, sayım denetimi kayıtları ve CSV içe aktarımları için **Toplu Geri Alma** (`batch_id`) desteği sunar.
* **Sıfır Kayan Nokta Sapması (`Millis`):** Kesirli birimleri (`kg`, `m`, `L`) 64 bit sabit noktalı binde birlerle (`1000 == 1.000`) saklar; böylece `0.1 + 0.2 == 0.3` tam olarak sağlanır ve standart SQLite `REAL` sütunlarıyla birlikte eşitlenir.
* **Defter-Stok Mutabakatı:** Tüm işlem günlüğünü `#1` kimliğinden itibaren yeniden oynatarak bakiye tutarlılığını kanıtlar veya onarır (`--verify` CLI seçeneği ya da arayüz denetçisi).

### Klavye, USB Barkod Okuyucu ve Mobil Kamera Öncelikli
* **Kalıcı Hızlı Tarama Çubuğu (`/` veya `F2`):** Her görünümde görünür; `Alt+1..5` mod düğmeleri (`Stock In`, `Stock Out`, `Lookup`, `Transfer`, `Adjust`), Web Audio geri bildirim sesleri ve otomatik **USB HID klavye takozu hızlı giriş algılayıcısı** sunar.
* **Çoklu Barkod ve Distribütör Takma Adları (`item_aliases`):** Üretici EAN/UPC kodlarını, tedarikçi parça numaralarını (Mouser, DigiKey, LCSC) ve dahili QR kodlarını tek bir katalog öğesine bağlar.
* **Eller Serbest Kutu ve Kit Taraması:** Etkin kutuyu değiştirmek için `LOC:<CODE>` etiketlerini, çok parçalı BOM kitlerini tüketmek/oluşturmak için `KIT:<CODE>` etiketlerini tarayın.
* **Bilinmeyen Barkod İş Akışı:** Kayıtlı olmayan kod tarandığında, barkod ve önerilen SKU önceden doldurulmuş şekilde *"Yeni Öğe Oluştur?"* istemi açılır.

### ERP Yükü Olmadan Atölye ve Depo İş Akışları
* **Hiyerarşik Konumlar:** Döngü önleme, ekmek kırıntısı yolları ve alt ağaç stok toplamlarıyla Odalar ▸ Raflar ▸ Katlar ▸ Kutular.
* **BOM ve Onarım Kitleri:** Parçaları montaj veya onarım kitlerinde gruplayın, canlı `Max Buildable` sayılarını izleyin ve tek bir `batch_id` altında atomik olarak kit çıkarın/monte edin.
* **Fiziksel Sayım Oturumları:** Bir rafı kesintisiz tarayın, canlı farkları (`Expected` ve `Counted` ve maliyet etkisi) inceleyin ve tek tıklamayla atomik `ADJUST` kayıtları oluşturun.
* **Alet ve Test Ekipmanı Ödünç Verme:** Multimetre, osiloskop ve aletleri (`borrower`, `due_at`, gecikme uyarıları) izleyin; tek tıkla stoğa iade edin.
* **Parti ve Son Kullanma / Kalibrasyon Uyarıları:** İsteğe bağlı parti numaraları ve son kullanma tarihleriyle panoda `EXPIRING_SOON` ve `EXPIRED` öğelerini gösterin.
* **Özel JSON Özellikleri:** Şema geçişi olmadan rastgele teknik özellikleri (`voltage`, `package`, `tolerance`, `thread`) saklayın ve filtreleyin.

### Taşıma, Etiketler, Yedekleme ve LAN Modu
* **CSV / Excel ve Pano Yapıştırma ile Taşıma:** CSV/TSV dosyalarını sürükleyip bırakın (`,`, `;`, `\t` ve UTF-8 BOM otomatik algılanır) veya Excel/Google Sheets'ten doğrudan yapıştırın (`Ctrl+V`); özel JSON özellikleri dâhil sütunları eşleyin, **sıfır değişiklikli Deneme Çalıştırması** ile önizleyin ve Excel'e hazır UTF-8 BOM CSV'leri dışa aktarın.
* **Saf Go Code128, QR ve Vektör PDF 1.4 Etiketleri:** Yerleşik Code128-B/C ve ISO/IEC 18004 QR oluşturucusu; **50×25 mm** ve **40×30 mm** termal rulolar, **A4 3×8 (24'lü)** ve **US Letter 3×10 (30'lu / Avery 5160)** sayfalar için baskıya hazır vektör PDF'ler dışa aktarır.
* **LAN Çoklu Tezgâh Modu (`--serve` / `--lan` + `--tls-auto`):** Ekrandaki Katıl QR koduyla Wi-Fi üzerinden yerel paylaşım; mobil kamera taraması için isteğe bağlı kendinden imzalı ECDSA HTTPS, hafif operatör PIN'leri ve HMAC-SHA256 web kancaları (`low_stock`, `transaction.created`).
* **Çevrimiçi Sıcak Yedekler:** Parçalanması giderilmiş `.db` anlık görüntüleri (`VACUUM INTO`) oluşturup indirin veya otomatik geri yükleme öncesi güvenlik yedeklemesiyle `.db` dosyalarını geri yükleyin.
* **Çevrimdışı ve Küresel:** Sıfır harici CDN isteği; `Intl` bölgeden bağımsız biçimlendirmeyle 7 yerleşik dil (`en`, `tr`, `es`, `de`, `zh`, `fr`, `it`).

---

## Doğrulanmış Mühendislik Performansı (`linux/amd64`, `CGO_ENABLED=0`)

| Ölçüt | Hedef | Ölçülen |
| :--- | :--- | :--- |
| **Tek Çalıştırılabilir Dosya Boyutu** | `< 20 MB` | **10,10 MiB** (`10.592.256` bayt) |
| **`/api/v1/health` Soğuk Başlangıç** | `< 500 ms` | **26,1 ms** |
| **50.000 SKU FTS5 Tam Metin Araması** | `< 10 ms` | **0,326 ms** (`326,6 µs`) |
| **50 bin SKU / 500 bin işlem Hızlı Tarama `OUT`** | Hızlı etkileşimli tarama | **2,07 ms** (`2,065 ms`) |
| **500.001 İşlemli Tam Defter Mutabakatı** | %100 tutarlılık | **651,06 ms** (`balanced=true`, `0` uyuşmazlık) |

---

## Hızlı Başlangıç ve Derleme

### Ön Koşullar
* Go `1.18+` (CGO, Node.js veya Docker gerekmez).

### Derleme ve Çalıştırma
```bash
# Tek dosyalı, kendi içinde her şeyi barındıran çalıştırılabilir dosyayı derle
make build

# Kratel'i Elektronik ve Onarım Atölyesi örnek veri kümesiyle başlat
./kratel --demo

# Veya özel bir veritabanı yoluyla başlat
./kratel --db /path/to/workshop.db
```

### Windows, macOS, Linux ve Raspberry Pi (`ARM64`) için Çapraz Derleme
```bash
make cross-build
```

---

## CLI Başvurusu

| Seçenek | Varsayılan | Açıklama |
| :--- | :--- | :--- |
| `--db <path>` | `kratel.db` (veya `$KRATEL_DB`) | Taşınabilir SQLite veritabanı dosyası yolu |
| `--addr <ip>` | `127.0.0.1` | HTTP dinleme adresi |
| `--port <num>` | `8765` | HTTP dinleme bağlantı noktası (sabitlenmediyse dolu olduğunda otomatik dener) |
| `--lan` | `false` | LAN çok cihazlı erişimi için `0.0.0.0` adresine bağlan ve Katıl QR kodunu yazdır |
| `--serve <host:port>` | `""` | Özel bağlama hedefi (örn. `--serve 0.0.0.0:8765`) |
| `--tls-auto` | `false` | Mobil kamera `getUserMedia` için bellekte ECDSA P-256 HTTPS sertifikası oluştur |
| `--no-browser` | `false` | Başlangıçta varsayılan tarayıcıyı otomatik açma |
| `--demo` | `false` | Veritabanı boşsa gerçekçi Elektronik ve Onarım Atölyesi örnek veri kümesini ekle |
| `--verify` | `false` | SQLite `integrity_check` ve tam defter mutabakatı çalıştırıp çık (`0`/`1`) |
| `--backup <file.db>` | `""` | `<file.db>` konumuna çevrimiçi SQLite anlık görüntü yedeği oluşturup çık |
| `--version` | `false` | Sürüm, derleme meta verileri ve diğer bilgileri yazdır |

---

## Klavye Kısayolları

* **`/`** veya **`F2`**: Kalıcı Hızlı Tarama Çubuğunu herhangi bir yerden odakla.
* **`Alt+1` .. `Alt+5`**: Hızlı Tarama modunu değiştir (`IN`, `OUT`, `LOOKUP`, `TRANSFER`, `ADJUST`).
* **`Ctrl+Z`** / **`Cmd+Z`**: Son taramayı veya hareket bildirimini geri al.
* **`Escape`**: Etkin kalıcı iletişim kutusunu veya ayrıntı çekmecesini kapat.

---

## REST API v1 Uç Noktaları

* **Sistem ve Pano:** `GET /api/v1/health`, `GET /api/v1/system/info`, `GET /api/v1/dashboard`
* **Hızlı Tarama ve Defter:** `POST /api/v1/scan`, `GET/POST /api/v1/transactions`, `GET /api/v1/transactions/{id}`, `POST /api/v1/transactions/{id}/undo`, `POST /api/v1/transactions/batch-undo`
* **Katalog ve Takma Adlar:** `GET/POST /api/v1/items`, `GET /api/v1/items/lookup`, `GET/PUT/DELETE /api/v1/items/{id}`, `POST /api/v1/items/{id}/barcode`, `POST /api/v1/items/{id}/archive`, `GET/POST/DELETE /api/v1/items/{id}/aliases`, `GET /api/v1/attributes`
* **Konumlar ve Tedarikçiler:** `GET/POST /api/v1/locations`, `GET/PUT/DELETE /api/v1/locations/{id}`, `GET /api/v1/locations/{id}/items`, `GET/POST /api/v1/suppliers`, `GET /api/v1/suppliers/reorder-list`, `GET/PUT/DELETE /api/v1/suppliers/{id}`
* **İş Akışları:** `/api/v1/kits`, `/api/v1/kits/{id}/execute`, `/api/v1/audits`, `/api/v1/audits/{id}/count`, `/api/v1/audits/{id}/commit`, `/api/v1/audits/{id}/cancel`, `/api/v1/loans`, `/api/v1/loans/{id}/return`
* **CSV ve Etiketler:** `POST /api/v1/csv/preview`, `POST /api/v1/csv/import`, `GET /api/v1/csv/export`, `GET /api/v1/labels/layouts`, `GET /api/v1/labels/svg`, `POST /api/v1/labels/pdf`
* **Yönetim:** `/api/v1/system/backups`, `/api/v1/system/backup/download`, `/api/v1/system/restore`, `/api/v1/system/reconcile`, `/api/v1/system/demo`, `/api/v1/settings`, `/api/v1/operators`, `/api/v1/webhooks`

---

## Test ve Doğrulama

```bash
# Yarış durumu algılayıcısıyla birim ve tümleştirme testlerini çalıştır
make test-race

# İlk kurulum, CSV içe aktarma ve barkod tarama için tarayıcı testlerini çalıştır
make build
npm ci
npx playwright install chromium
npm run test:browser

# 50.000 SKU / 500.000 işlem ölçek kıyaslamasını çalıştır
make bench
```

Node.js ve Playwright yalnızca tarayıcı testleri için gereklidir; Kratel'i derlemek veya çalıştırmak için gerekmez.

---

## Lisans

Kratel, **GNU Genel Kamu Lisansı v3.0 (`GPL-3.0`)** kapsamında özgür yazılımdır. Ayrıntılar için [LICENSE](./LICENSE) dosyasına bakın.
