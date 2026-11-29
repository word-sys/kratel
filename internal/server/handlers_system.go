package server

import (
	"fmt"
	"io"
	"net/http"
	"strings"

	"github.com/word-sys/kratel/internal/apperr"
	"github.com/word-sys/kratel/internal/backup"
	"github.com/word-sys/kratel/internal/demo"
	"github.com/word-sys/kratel/internal/models"
	"github.com/word-sys/kratel/internal/settings"
	"github.com/word-sys/kratel/internal/webhooks"
)

const maxRestoreDBBytes = 128 * 1024 * 1024 // 128 MB max restore file upload

func (s *Server) handleSystemBackups(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()

	switch r.Method {
	case http.MethodGet:
		snaps, err := s.backup.ListSnapshots(ctx)
		if err != nil {
			writeError(w, err)
			return
		}
		if snaps == nil {
			snaps = []backup.SnapshotInfo{}
		}
		writeJSON(w, http.StatusOK, map[string]interface{}{
			"backup_dir": s.backup.BackupDir(),
			"backups":    snaps,
		})

	case http.MethodPost:
		snap, err := s.backup.CreateSnapshot(ctx, "")
		if err != nil {
			writeError(w, err)
			return
		}
		writeJSON(w, http.StatusCreated, snap)

	default:
		writeError(w, apperr.Validation("method", "method not allowed"))
	}
}

func (s *Server) handleSystemBackupFile(w http.ResponseWriter, r *http.Request) {
	filename := strings.TrimSpace(strings.TrimPrefix(r.URL.Path, "/api/v1/system/backups/"))
	if filename == "" {
		writeError(w, apperr.NotFound("backup", ""))
		return
	}
	if r.Method != http.MethodDelete {
		writeError(w, apperr.Validation("method", "DELETE required"))
		return
	}
	if err := s.backup.DeleteSnapshot(r.Context(), filename); err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"deleted": true})
}

func (s *Server) handleSystemBackupDownload(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeError(w, apperr.Validation("method", "GET required"))
		return
	}
	data, info, err := s.backup.CreateSnapshotBytes(r.Context())
	if err != nil {
		writeError(w, err)
		return
	}
	w.Header().Set("Content-Type", "application/x-sqlite3")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, info.Filename))
	w.Header().Set("X-Kratel-SHA256", info.SHA256)
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(data)
}

func (s *Server) handleSystemRestore(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeError(w, apperr.Validation("method", "POST required"))
		return
	}

	ctx := r.Context()
	ct := strings.ToLower(r.Header.Get("Content-Type"))

	if strings.Contains(ct, "application/json") {
		var body struct {
			Filename string `json:"filename"`
		}
		if err := decodeJSON(r, &body); err != nil {
			writeError(w, err)
			return
		}
		res, err := s.backup.RestoreFromLocalSnapshot(ctx, body.Filename)
		if err != nil {
			writeError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, res)
		return
	}

	var data []byte
	if strings.Contains(ct, "multipart/form-data") {
		if err := r.ParseMultipartForm(maxRestoreDBBytes); err != nil {
			writeError(w, apperr.Validation("file", "failed to parse multipart restore upload"))
			return
		}
		file, _, err := r.FormFile("file")
		if err != nil {
			writeError(w, apperr.Validation("file", "multipart form must include a 'file' field"))
			return
		}
		defer func() {
			_ = file.Close()
		}()
		raw, err := io.ReadAll(io.LimitReader(file, maxRestoreDBBytes+1))
		if err != nil {
			writeError(w, apperr.Validation("file", "failed to read uploaded .db file"))
			return
		}
		if int64(len(raw)) > maxRestoreDBBytes {
			writeError(w, apperr.Validation("file", "restore database file exceeds 128 MB cap"))
			return
		}
		data = raw
	} else {
		defer func() {
			_ = r.Body.Close()
		}()
		raw, err := io.ReadAll(io.LimitReader(r.Body, maxRestoreDBBytes+1))
		if err != nil {
			writeError(w, apperr.Validation("body", "failed to read database upload"))
			return
		}
		if int64(len(raw)) > maxRestoreDBBytes {
			writeError(w, apperr.Validation("body", "restore database payload exceeds 128 MB cap"))
			return
		}
		data = raw
	}

	res, err := s.backup.RestoreSnapshot(ctx, data)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, res)
}

func (s *Server) handleSystemReconcile(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeError(w, apperr.Validation("method", "POST required"))
		return
	}
	repair := parseQueryBool(r, "repair")
	if r.Body != nil && r.ContentLength != 0 {
		var body struct {
			Repair bool `json:"repair"`
		}
		if err := decodeJSON(r, &body); err == nil && body.Repair {
			repair = true
		}
	}

	rep, err := s.ledger.ReconcileLedger(r.Context(), repair)
	if err != nil {
		writeError(w, err)
		return
	}
	if rep.Mismatches == nil {
		rep.Mismatches = nil // keep clean JSON
	}
	writeJSON(w, http.StatusOK, rep)
}

func (s *Server) handleSystemDemo(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeError(w, apperr.Validation("method", "POST required"))
		return
	}
	force := parseQueryBool(r, "force")
	if r.Body != nil && r.ContentLength != 0 {
		var body struct {
			Force bool `json:"force"`
		}
		if err := decodeJSON(r, &body); err == nil && body.Force {
			force = true
		}
	}

	res, err := demo.SeedWorkshopDemo(r.Context(), s.store, force)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, res)
}

func (s *Server) handleSettings(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()

	switch r.Method {
	case http.MethodGet:
		cfg, err := s.settings.Get(ctx)
		if err != nil {
			writeError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, cfg)

	case http.MethodPut:
		var in settings.ShopSettings
		if err := decodeJSON(r, &in); err != nil {
			writeError(w, err)
			return
		}
		updated, err := s.settings.Update(ctx, in)
		if err != nil {
			writeError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, updated)

	default:
		writeError(w, apperr.Validation("method", "method not allowed"))
	}
}

func (s *Server) handleOperatorsCollection(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()

	switch r.Method {
	case http.MethodGet:
		ops, err := s.settings.ListOperators(ctx)
		if err != nil {
			writeError(w, err)
			return
		}
		if ops == nil {
			ops = []settings.Operator{}
		}
		writeJSON(w, http.StatusOK, map[string]interface{}{
			"operators": ops,
		})

	case http.MethodPost:
		var in settings.OperatorInput
		if err := decodeJSON(r, &in); err != nil {
			writeError(w, err)
			return
		}
		created, err := s.settings.CreateOperator(ctx, in)
		if err != nil {
			writeError(w, err)
			return
		}
		writeJSON(w, http.StatusCreated, created)

	default:
		writeError(w, apperr.Validation("method", "method not allowed"))
	}
}

func (s *Server) handleOperatorResource(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	rest := strings.TrimPrefix(r.URL.Path, "/api/v1/operators/")
	parts := strings.Split(strings.Trim(rest, "/"), "/")
	if len(parts) == 0 || parts[0] == "" {
		writeError(w, apperr.NotFound("operator", ""))
		return
	}

	opID, err := parseIDParam(parts[0], "operator_id")
	if err != nil {
		writeError(w, err)
		return
	}

	if len(parts) == 2 && parts[1] == "verify" && r.Method == http.MethodPost {
		var body struct {
			PIN string `json:"pin"`
		}
		if r.Body != nil && r.ContentLength != 0 {
			if err := decodeJSON(r, &body); err != nil {
				writeError(w, err)
				return
			}
		}
		op, err := s.settings.VerifyOperatorPIN(ctx, opID, body.PIN)
		if err != nil {
			writeError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]interface{}{
			"verified": true,
			"operator": op,
		})
		return
	}

	if len(parts) != 1 {
		writeError(w, apperr.NotFound("endpoint", r.URL.Path))
		return
	}

	switch r.Method {
	case http.MethodPut:
		var in settings.OperatorInput
		if err := decodeJSON(r, &in); err != nil {
			writeError(w, err)
			return
		}
		updated, err := s.settings.UpdateOperator(ctx, opID, in)
		if err != nil {
			writeError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, updated)

	case http.MethodDelete:
		if err := s.settings.DeleteOperator(ctx, opID); err != nil {
			writeError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]bool{"deleted": true})

	default:
		writeError(w, apperr.Validation("method", "method not allowed"))
	}
}

func (s *Server) handleWebhooksCollection(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()

	switch r.Method {
	case http.MethodGet:
		hooks, err := s.webhooks.ListWebhooks(ctx)
		if err != nil {
			writeError(w, err)
			return
		}
		if hooks == nil {
			hooks = []webhooks.Webhook{}
		}
		writeJSON(w, http.StatusOK, map[string]interface{}{
			"webhooks": hooks,
		})

	case http.MethodPost:
		var in webhooks.WebhookInput
		if err := decodeJSON(r, &in); err != nil {
			writeError(w, err)
			return
		}
		created, err := s.webhooks.CreateWebhook(ctx, in)
		if err != nil {
			writeError(w, err)
			return
		}
		writeJSON(w, http.StatusCreated, created)

	default:
		writeError(w, apperr.Validation("method", "method not allowed"))
	}
}

func (s *Server) handleWebhookResource(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	rest := strings.TrimPrefix(r.URL.Path, "/api/v1/webhooks/")
	parts := strings.Split(strings.Trim(rest, "/"), "/")
	if len(parts) == 0 || parts[0] == "" {
		writeError(w, apperr.NotFound("webhook", ""))
		return
	}

	whID, err := parseIDParam(parts[0], "webhook_id")
	if err != nil {
		writeError(w, err)
		return
	}

	if len(parts) == 2 && parts[1] == "test" && r.Method == http.MethodPost {
		res, err := s.webhooks.SendTestEvent(ctx, whID)
		if err != nil {
			writeError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, res)
		return
	}

	if len(parts) == 1 && r.Method == http.MethodDelete {
		if err := s.webhooks.DeleteWebhook(ctx, whID); err != nil {
			writeError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]bool{"deleted": true})
		return
	}

	writeError(w, apperr.NotFound("endpoint", r.URL.Path))
}

// Unused models import guard check (models used via json serialization in handlers_dashboard/workflows)
var _ = models.Item{}
