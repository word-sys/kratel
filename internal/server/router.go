package server

import (
	"io/fs"
	"net/http"
	"strings"

	"github.com/word-sys/kratel/internal/apperr"
)

// Handler constructs the root HTTP handler mounting all /api/v1 REST endpoints
// and the embedded offline Web UI filesystem (when staticFS != nil).
func (s *Server) Handler(staticFS fs.FS) http.Handler {
	mux := http.NewServeMux()

	// Health, Dashboard & System Info
	mux.HandleFunc("/api/v1/health", s.handleHealth)
	mux.HandleFunc("/api/v1/system/info", s.handleSystemInfo)
	mux.HandleFunc("/api/v1/dashboard", s.handleDashboard)

	// Quick-Scan & Immutable Ledger
	mux.HandleFunc("/api/v1/scan", s.handleQuickScan)
	mux.HandleFunc("/api/v1/transactions", s.handleTransactionsCollection)
	mux.HandleFunc("/api/v1/transactions/", s.handleTransactionResource)

	// Catalog Items, Aliases & Custom Attributes
	mux.HandleFunc("/api/v1/items", s.handleItemsCollection)
	mux.HandleFunc("/api/v1/items/", s.handleItemResource)
	mux.HandleFunc("/api/v1/attributes", s.handleAttributesDiscover)

	// Hierarchical Storage Locations & Suppliers
	mux.HandleFunc("/api/v1/locations", s.handleLocationsCollection)
	mux.HandleFunc("/api/v1/locations/", s.handleLocationResource)
	mux.HandleFunc("/api/v1/suppliers", s.handleSuppliersCollection)
	mux.HandleFunc("/api/v1/suppliers/", s.handleSupplierResource)

	// Global Gap Workflows: BOM/Kits, Cycle-Count Audits, Tool Loans
	mux.HandleFunc("/api/v1/kits", s.handleKitsCollection)
	mux.HandleFunc("/api/v1/kits/", s.handleKitResource)
	mux.HandleFunc("/api/v1/audits", s.handleAuditsCollection)
	mux.HandleFunc("/api/v1/audits/", s.handleAuditResource)
	mux.HandleFunc("/api/v1/loans", s.handleLoansCollection)
	mux.HandleFunc("/api/v1/loans/", s.handleLoanResource)

	// CSV Migration & Pure-Go Label Studio
	mux.HandleFunc("/api/v1/csv/preview", s.handleCSVPreview)
	mux.HandleFunc("/api/v1/csv/import", s.handleCSVImport)
	mux.HandleFunc("/api/v1/csv/export", s.handleCSVExport)
	mux.HandleFunc("/api/v1/labels/layouts", s.handleLabelLayouts)
	mux.HandleFunc("/api/v1/labels/svg", s.handleLabelSVG)
	mux.HandleFunc("/api/v1/labels/pdf", s.handleLabelPDF)

	// System Administration: Backups, Restore, Reconcile, Demo, Settings, Operators, Webhooks
	mux.HandleFunc("/api/v1/system/backups", s.handleSystemBackups)
	mux.HandleFunc("/api/v1/system/backups/", s.handleSystemBackupFile)
	mux.HandleFunc("/api/v1/system/backup/download", s.handleSystemBackupDownload)
	mux.HandleFunc("/api/v1/system/restore", s.handleSystemRestore)
	mux.HandleFunc("/api/v1/system/reconcile", s.handleSystemReconcile)
	mux.HandleFunc("/api/v1/system/demo", s.handleSystemDemo)
	mux.HandleFunc("/api/v1/settings", s.handleSettings)
	mux.HandleFunc("/api/v1/operators", s.handleOperatorsCollection)
	mux.HandleFunc("/api/v1/operators/", s.handleOperatorResource)
	mux.HandleFunc("/api/v1/webhooks", s.handleWebhooksCollection)
	mux.HandleFunc("/api/v1/webhooks/", s.handleWebhookResource)

	// Unknown /api/* routes always return structured JSON 404
	mux.HandleFunc("/api/", func(w http.ResponseWriter, r *http.Request) {
		writeError(w, apperr.NotFound("api_route", r.URL.Path))
	})

	// Embedded Offline Web UI
	if staticFS != nil {
		fileServer := http.FileServer(http.FS(staticFS))
		mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
			clean := strings.TrimPrefix(r.URL.Path, "/")
			if clean == "" {
				clean = "index.html"
			}
			// Serve static assets & locale JSON directly; fallback to index.html for SPA routes
			if f, err := staticFS.Open(clean); err == nil {
				_ = f.Close()
				fileServer.ServeHTTP(w, r)
				return
			}
			r2 := r.Clone(r.Context())
			r2.URL.Path = "/"
			fileServer.ServeHTTP(w, r2)
		})
	} else {
		mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "text/plain; charset=utf-8")
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte("Kratel API Server Ready"))
		})
	}

	return withMiddleware(mux)
}
