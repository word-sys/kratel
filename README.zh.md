Languages: [English](README.md) | [Türkçe](README.tr.md) | [Español](README.es.md) | [Deutsch](README.de.md) | **简体中文** | [Français](README.fr.md) | [Italiano](README.it.md)

# Kratel (`kratel`)

> **一款无需配置、离线优先的单文件库存台账，可在任何操作系统上原生运行，弥合脆弱的电子表格与臃肿 ERP 系统之间的差距。**

**Kratel** 以单个自包含的 **10.1 MiB 可执行文件**发布，由单个便携式 **SQLite `.db` 文件（WAL + FTS5）**提供支持。下载或构建一个二进制文件并启动，导入 Excel/CSV 表格（也可直接按 `Ctrl+V` 粘贴），即可使用标准 USB 扫描器或同一局域网 Wi-Fi 内的手机扫描条码。无需 Docker、Python/Node 运行时、云账户或互联网。

| 浅色主题 | 深色主题 |
| :---: | :---: |
| ![浅色主题下显示车间示例库存的 Kratel 仪表板](docs/screenshots/dashboard.png) | ![深色主题下显示车间示例库存的 Kratel 仪表板](docs/screenshots/dashboard-dark.png) |

---

## 主要功能

### 以台账为核心的完整性与精确性
* **不可变库存流水：** 所有库存余额都由只追加的 `transactions` 日志（`IN`、`OUT`、`TRANSFER`、`ADJUST`）、原子化的 `stock_levels` 物化数据和完整审计历史驱动。
* **一键补偿撤销（`Ctrl+Z`）：** 通过不可变补偿交易（`reference_tx_id`）可靠地撤销操作；套件执行、盘点提交和 CSV 导入支持**批量撤销**（`batch_id`）。
* **零浮点误差（`Millis`）：** 使用 64 位定点千分单位（`1000 == 1.000`）存储分数单位（`kg`、`m`、`L`），保证 `0.1 + 0.2 == 0.3` 精确成立，并与标准 SQLite `REAL` 列同步。
* **流水与库存对账：** 从交易 ID `#1` 起重放整个交易日志，以证明或修复库存余额一致性（`--verify` CLI 选项或界面审计工具）。

### 优先支持键盘、USB 扫描器和手机摄像头
* **常驻快速扫描栏（`/` 或 `F2`）：** 在所有视图中始终可见，支持 `Alt+1..5` 模式（`Stock In`、`Stock Out`、`Lookup`、`Transfer`、`Adjust`）、Web Audio 提示音和自动 **USB HID 键盘楔形扫描器突发输入检测**。
* **多个条码和经销商别名（`item_aliases`）：** 将制造商 EAN/UPC 条码、供应商料号（Mouser、DigiKey、LCSC）和内部 QR 码关联到同一目录物品。
* **免手动库位和套件扫描：** 扫描 `LOC:<CODE>` 标签切换当前库位，或扫描 `KIT:<CODE>` 标签来消耗/组装多零件 BOM 套件。
* **未知条码处理流程：** 扫描未登记的条码时，立即显示“创建新物品？”提示，并预填条码和建议的 SKU。

### 无需 ERP 臃肿功能的车间与仓库流程
* **分层库位：** 房间 ▸ 货架 ▸ 层板 ▸ 储物格，提供循环引用防护、面包屑路径和子树库存汇总。
* **BOM 与维修套件：** 将零件分组为装配或维修套件，实时跟踪 `Max Buildable` 数量，并使用单个 `batch_id` 原子化发料/组装。
* **实物盘点会话：** 连续扫描货架，查看实时差异（`Expected` 与 `Counted` 及成本影响），一键提交原子化 `ADJUST` 记录。
* **工具和测试设备借出：** 跟踪可归还的万用表、示波器和工具（`borrower`、`due_at`、逾期提醒），并一键归还入库。
* **批次、有效期和校准提醒：** 可选批次号和有效期，并在仪表板显示 `EXPIRING_SOON` 和 `EXPIRED` 物品。
* **自定义 JSON 属性：** 无需迁移数据库架构，即可存储和筛选任意技术规格（`voltage`、`package`、`tolerance`、`thread`）。

### 数据迁移、标签、备份和 LAN 模式
* **CSV/Excel 和剪贴板粘贴迁移：** 拖放 CSV/TSV 文件（自动检测 `,`、`;`、`\t` 和 UTF-8 BOM），或从 Excel/Google Sheets 直接粘贴（`Ctrl+V`）；交互式映射列（包括自定义 JSON 属性），通过**零数据库变更的试运行**预览，并导出适用于 Excel 的 UTF-8 BOM CSV。
* **纯 Go Code128、QR 和矢量 PDF 1.4 标签：** 内置 Code128-B/C 和 ISO/IEC 18004 QR 生成器，可导出适用于 **50×25 mm**、**40×30 mm** 热敏卷纸、**A4 3×8（24 张）**和 **US Letter 3×10（30 张 / Avery 5160）**纸张的打印级矢量 PDF。
* **LAN 多工位模式（`--serve` / `--lan` + `--tls-auto`）：** 通过屏幕上的加入二维码在 Wi-Fi 局域网共享；可选自签名 ECDSA HTTPS 以支持手机摄像头扫描、轻量级操作员 PIN，以及 HMAC-SHA256 Webhook（`low_stock`、`transaction.created`）。
* **在线热备份：** 创建并下载碎片整理后的 `.db` 快照（`VACUUM INTO`），或恢复上传的 `.db` 文件；恢复前会自动创建安全备份。
* **离线与全球化：** 不请求外部 CDN，内置 7 种语言（`en`、`tr`、`es`、`de`、`zh`、`fr`、`it），并通过 `Intl` 实现与地区无关的格式化。

---

## 已验证的工程基准（`linux/amd64`，`CGO_ENABLED=0`）

| 基准项目 | 目标 | 实测 |
| :--- | :--- | :--- |
| **单个二进制文件大小** | `< 20 MB` | **10.10 MiB**（`10,592,256` 字节） |
| **`/api/v1/health` 冷启动** | `< 500 ms` | **26.1 ms** |
| **50,000 SKU FTS5 全文搜索** | `< 10 ms` | **0.326 ms**（`326.6 µs`） |
| **50k SKU / 500k 交易快速扫描 `OUT`** | 快速交互扫描 | **2.07 ms**（`2.065 ms`） |
| **500,001 笔交易的完整台账对账** | 100% 一致 | **651.06 ms**（`balanced=true`，`0` 个不匹配项） |

---

## 快速开始与构建

### 环境要求
* Go `1.18+`（无需 CGO、Node.js 或 Docker）。

### 构建并运行
```bash
# 构建单个自包含可执行文件
make build

# 使用电子与维修车间示例数据启动 Kratel
./kratel --demo

# 或指定自定义数据库路径启动
./kratel --db /path/to/workshop.db
```

### 为 Windows、macOS、Linux 和 Raspberry Pi（`ARM64`）交叉编译
```bash
make cross-build
```

---

## CLI 参数

| 参数 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `--db <path>` | `kratel.db`（或 `$KRATEL_DB`） | 便携式 SQLite 数据库文件路径 |
| `--addr <ip>` | `127.0.0.1` | HTTP 监听地址 |
| `--port <num>` | `8765` | HTTP 监听端口（未固定且端口被占用时自动尝试其他端口） |
| `--lan` | `false` | 绑定到 `0.0.0.0` 以启用局域网多设备访问，并打印加入二维码 |
| `--serve <host:port>` | `""` | 自定义绑定目标（例如 `--serve 0.0.0.0:8765`） |
| `--tls-auto` | `false` | 在内存中生成 ECDSA P-256 HTTPS 证书，用于手机摄像头 `getUserMedia` |
| `--no-browser` | `false` | 启动时不自动打开默认浏览器 |
| `--demo` | `false` | 数据库为空时填充真实的电子与维修车间示例数据 |
| `--verify` | `false` | 运行 SQLite `integrity_check` 和完整台账对账后退出（`0`/`1`） |
| `--backup <file.db>` | `""` | 创建在线 SQLite 快照备份到 `<file.db>` 后退出 |
| `--version` | `false` | 打印版本和构建元数据后退出 |

---

## 键盘快捷键

* **`/`** 或 **`F2`**：从任意位置聚焦常驻快速扫描栏。
* **`Alt+1` .. `Alt+5`**：切换快速扫描模式（`IN`、`OUT`、`LOOKUP`、`TRANSFER`、`ADJUST`）。
* **`Ctrl+Z`** / **`Cmd+Z`**：撤销最近一次扫描或库存变动通知。
* **`Escape`**：关闭当前模态对话框或详情抽屉。

---

## REST API v1 端点

* **系统与仪表板：** `GET /api/v1/health`、`GET /api/v1/system/info`、`GET /api/v1/dashboard`
* **快速扫描与台账：** `POST /api/v1/scan`、`GET/POST /api/v1/transactions`、`GET /api/v1/transactions/{id}`、`POST /api/v1/transactions/{id}/undo`、`POST /api/v1/transactions/batch-undo`
* **目录与别名：** `GET/POST /api/v1/items`、`GET /api/v1/items/lookup`、`GET/PUT/DELETE /api/v1/items/{id}`、`POST /api/v1/items/{id}/barcode`、`POST /api/v1/items/{id}/archive`、`GET/POST/DELETE /api/v1/items/{id}/aliases`、`GET /api/v1/attributes`
* **库位与供应商：** `GET/POST /api/v1/locations`、`GET/PUT/DELETE /api/v1/locations/{id}`、`GET /api/v1/locations/{id}/items`、`GET/POST /api/v1/suppliers`、`GET /api/v1/suppliers/reorder-list`、`GET/PUT/DELETE /api/v1/suppliers/{id}`
* **工作流程：** `/api/v1/kits`、`/api/v1/kits/{id}/execute`、`/api/v1/audits`、`/api/v1/audits/{id}/count`、`/api/v1/audits/{id}/commit`、`/api/v1/audits/{id}/cancel`、`/api/v1/loans`、`/api/v1/loans/{id}/return`
* **CSV 与标签：** `POST /api/v1/csv/preview`、`POST /api/v1/csv/import`、`GET /api/v1/csv/export`、`GET /api/v1/labels/layouts`、`GET /api/v1/labels/svg`、`POST /api/v1/labels/pdf`
* **管理：** `/api/v1/system/backups`、`/api/v1/system/backup/download`、`/api/v1/system/restore`、`/api/v1/system/reconcile`、`/api/v1/system/demo`、`/api/v1/settings`、`/api/v1/operators`、`/api/v1/webhooks`

---

## 测试与验证

```bash
# 使用 Go 竞态检测器运行单元与集成测试
make test-race

# 运行引导、CSV 导入和条码扫描的浏览器冒烟测试
make build
npm ci
npx playwright install chromium
npm run test:browser

# 运行 50,000 SKU / 500,000 笔交易规模基准测试
make bench
```

Node.js 和 Playwright 仅用于浏览器冒烟测试；构建或运行 Kratel 不需要它们。

---

## 许可证

Kratel 是基于 **GNU 通用公共许可证 v3.0（`GPL-3.0`）**授权的自由软件。详见 [LICENSE](./LICENSE)。
