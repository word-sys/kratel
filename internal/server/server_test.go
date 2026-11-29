package server

import (
	"bytes"
	"context"
	"crypto/tls"
	"encoding/json"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"

	"github.com/word-sys/kratel/internal/db"
	"github.com/word-sys/kratel/internal/ledger"
)

func setupTestServer(t *testing.T, fileBacked bool) (*db.Store, *Server, *httptest.Server) {
	t.Helper()
	dbPath := ":memory:"
	if fileBacked {
		dbPath = filepath.Join(t.TempDir(), "kratel.db")
	}
	store, err := db.Open(context.Background(), dbPath)
	if err != nil {
		t.Fatalf("db.Open failed: %v", err)
	}
	srv := NewServer(store, Config{
		BindAddr: "127.0.0.1",
		Port:     8765,
	})
	ts := httptest.NewServer(srv.Handler(nil))
	t.Cleanup(func() {
		ts.Close()
		srv.Close()
		_ = store.Close()
	})
	return store, srv, ts
}

func doJSONReq(t *testing.T, client *http.Client, method, url string, payload interface{}) (*http.Response, []byte) {
	t.Helper()
	var bodyReader io.Reader
	if payload != nil {
		raw, err := json.Marshal(payload)
		if err != nil {
			t.Fatalf("json.Marshal failed: %v", err)
		}
		bodyReader = bytes.NewReader(raw)
	}
	req, err := http.NewRequest(method, url, bodyReader)
	if err != nil {
		t.Fatalf("NewRequest(%s %s) failed: %v", method, url, err)
	}
	if payload != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	req.Header.Set("X-Kratel-Operator", "TestTech")

	resp, err := client.Do(req)
	if err != nil {
		t.Fatalf("%s %s failed: %v", method, url, err)
	}
	defer func() {
		_ = resp.Body.Close()
	}()
	rawResp, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("read response failed: %v", err)
	}
	return resp, rawResp
}

func TestRESTAPIEndToEndWorkflows(t *testing.T) {
	_, _, ts := setupTestServer(t, true)
	client := ts.Client()

	// 1. Health & System Info & Latency Header
	resp, raw := doJSONReq(t, client, http.MethodGet, ts.URL+"/api/v1/health", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("GET /health status=%d body=%s", resp.StatusCode, string(raw))
	}
	if resp.Header.Get("X-Kratel-Duration-Ms") == "" {
		t.Error("expected X-Kratel-Duration-Ms header on API response")
	}

	// 2. Seed Workshop Demo via API
	resp, raw = doJSONReq(t, client, http.MethodPost, ts.URL+"/api/v1/system/demo", map[string]bool{})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("POST /system/demo status=%d body=%s", resp.StatusCode, string(raw))
	}

	// 3. Dashboard summary check
	resp, raw = doJSONReq(t, client, http.MethodGet, ts.URL+"/api/v1/dashboard", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("GET /dashboard status=%d body=%s", resp.StatusCode, string(raw))
	}
	var dash map[string]interface{}
	_ = json.Unmarshal(raw, &dash)
	if int(dash["total_active_items"].(float64)) != 18 {
		t.Fatalf("expected 18 demo active items on dashboard, got %v", dash["total_active_items"])
	}

	// 4. Quick-Scan IN using distributor alias ("MOUSER-ESP32S3") + Undo
	resp, raw = doJSONReq(t, client, http.MethodPost, ts.URL+"/api/v1/scan", map[string]interface{}{
		"code":     "MOUSER-ESP32S3",
		"mode":     "IN",
		"quantity": "5",
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("POST /scan status=%d body=%s", resp.StatusCode, string(raw))
	}
	var scanRes ledger.QuickScanResult
	if err := json.Unmarshal(raw, &scanRes); err != nil {
		t.Fatalf("unmarshal QuickScanResult failed: %v", err)
	}
	if scanRes.Action != ledger.ScanActionMovementRecorded || scanRes.UndoTxID == 0 {
		t.Fatalf("unexpected scan response: %+v", scanRes)
	}

	// Undo the Quick-Scan movement
	resp, raw = doJSONReq(t, client, http.MethodPost, ts.URL+"/api/v1/transactions/"+itoa(scanRes.UndoTxID)+"/undo", map[string]string{})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("POST /transactions/{id}/undo status=%d body=%s", resp.StatusCode, string(raw))
	}

	// 5. Unknown barcode scan prompt
	resp, raw = doJSONReq(t, client, http.MethodPost, ts.URL+"/api/v1/scan", map[string]interface{}{
		"code": "UNKNOWN-999111",
		"mode": "OUT",
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("POST /scan unknown status=%d", resp.StatusCode)
	}
	var unkRes ledger.QuickScanResult
	_ = json.Unmarshal(raw, &unkRes)
	if !unkRes.UnknownBarcode || unkRes.SuggestedSKU == "" {
		t.Fatalf("expected unknown_barcode=true with suggested_sku, got %+v", unkRes)
	}

	// 6. Create Item + Alias + FTS5 + Custom Attribute Filter
	resp, raw = doJSONReq(t, client, http.MethodPost, ts.URL+"/api/v1/items", map[string]interface{}{
		"sku":              "API-MOSFET-IRLZ44",
		"barcode":          "8690009998881",
		"name":             "IRLZ44N Logic-Level MOSFET",
		"category":         "Semiconductors",
		"unit":             "pcs",
		"opening_quantity": "20",
		"attributes":       map[string]string{"vds": "55V", "rds_on": "22mOhm"},
	})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("POST /items status=%d body=%s", resp.StatusCode, string(raw))
	}

	resp, raw = doJSONReq(t, client, http.MethodGet, ts.URL+"/api/v1/items?q=IRLZ44N&attr_key=vds&attr_val=55V", nil)
	if resp.StatusCode != http.StatusOK || !strings.Contains(string(raw), "API-MOSFET-IRLZ44") {
		t.Fatalf("GET /items FTS5+attr filter failed: status=%d body=%s", resp.StatusCode, string(raw))
	}

	// 7. CSV Clipboard TSV Preview, Dry-Run, Import & Export
	tsv := "SKU\tName\tQty\tBin\nTSV-CAP-1\tTantalum Cap 10uF\t30\tA-01-B1\n"
	resp, raw = doJSONReq(t, client, http.MethodPost, ts.URL+"/api/v1/csv/preview", map[string]string{"csv_text": tsv})
	if resp.StatusCode != http.StatusOK || !strings.Contains(string(raw), "TSV-CAP-1") {
		t.Fatalf("POST /csv/preview failed: status=%d body=%s", resp.StatusCode, string(raw))
	}

	resp, raw = doJSONReq(t, client, http.MethodPost, ts.URL+"/api/v1/csv/import", map[string]interface{}{
		"csv_text":         tsv,
		"duplicate_policy": "SKIP",
		"dry_run":          false,
	})
	if resp.StatusCode != http.StatusOK || !strings.Contains(string(raw), `"items_created":1`) {
		t.Fatalf("POST /csv/import failed: status=%d body=%s", resp.StatusCode, string(raw))
	}

	resp, raw = doJSONReq(t, client, http.MethodGet, ts.URL+"/api/v1/csv/export?type=items&bom=true", nil)
	if resp.StatusCode != http.StatusOK || !strings.Contains(string(raw), "TSV-CAP-1") {
		t.Fatalf("GET /csv/export failed: status=%d", resp.StatusCode)
	}

	// 8. Labels SVG & PDF generation
	resp, raw = doJSONReq(t, client, http.MethodGet, ts.URL+"/api/v1/labels/svg?target_type=custom&code=KRT-0001&style=qr", nil)
	if resp.StatusCode != http.StatusOK || !strings.Contains(string(raw), "<svg ") {
		t.Fatalf("GET /labels/svg failed: status=%d body=%s", resp.StatusCode, string(raw))
	}

	resp, raw = doJSONReq(t, client, http.MethodPost, ts.URL+"/api/v1/labels/pdf", map[string]interface{}{
		"layout": "thermal_50x25",
		"style":  "code128",
		"entries": []map[string]interface{}{
			{"target_type": "item", "id": 1, "copies": 2},
		},
	})
	if resp.StatusCode != http.StatusOK || !bytes.HasPrefix(raw, []byte("%PDF-1.4")) {
		t.Fatalf("POST /labels/pdf failed: status=%d", resp.StatusCode)
	}

	// 9. Operator PIN check (valid 200 vs invalid 401)
	resp, raw = doJSONReq(t, client, http.MethodPost, ts.URL+"/api/v1/operators", map[string]string{
		"name": "PinTech",
		"role": "Tech",
		"pin":  "1357",
	})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("POST /operators failed: status=%d body=%s", resp.StatusCode, string(raw))
	}
	var opObj struct {
		ID int64 `json:"id"`
	}
	_ = json.Unmarshal(raw, &opObj)

	resp, _ = doJSONReq(t, client, http.MethodPost, ts.URL+"/api/v1/operators/"+itoa(opObj.ID)+"/verify", map[string]string{"pin": "9999"})
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 Unauthorized on wrong PIN, got %d", resp.StatusCode)
	}
	resp, _ = doJSONReq(t, client, http.MethodPost, ts.URL+"/api/v1/operators/"+itoa(opObj.ID)+"/verify", map[string]string{"pin": "1357"})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK on valid PIN, got %d", resp.StatusCode)
	}

	// 10. Ledger Reconcile + Snapshot Download + Multipart Restore
	resp, raw = doJSONReq(t, client, http.MethodPost, ts.URL+"/api/v1/system/reconcile", map[string]bool{"repair": false})
	if resp.StatusCode != http.StatusOK || !strings.Contains(string(raw), `"balanced":true`) {
		t.Fatalf("POST /system/reconcile failed: status=%d body=%s", resp.StatusCode, string(raw))
	}

	resp, snapBytes := doJSONReq(t, client, http.MethodGet, ts.URL+"/api/v1/system/backup/download", nil)
	if resp.StatusCode != http.StatusOK || !bytes.HasPrefix(snapBytes, []byte("SQLite format 3\x00")) {
		t.Fatalf("GET /system/backup/download failed: status=%d len=%d", resp.StatusCode, len(snapBytes))
	}

	// Upload snapshot via multipart form restore
	var mpBuf bytes.Buffer
	mw := multipart.NewWriter(&mpBuf)
	fw, err := mw.CreateFormFile("file", "restore.db")
	if err != nil {
		t.Fatalf("CreateFormFile failed: %v", err)
	}
	_, _ = fw.Write(snapBytes)
	_ = mw.Close()

	req, _ := http.NewRequest(http.MethodPost, ts.URL+"/api/v1/system/restore", &mpBuf)
	req.Header.Set("Content-Type", mw.FormDataContentType())
	restoreResp, err := client.Do(req)
	if err != nil {
		t.Fatalf("POST /system/restore failed: %v", err)
	}
	_ = restoreResp.Body.Close()
	if restoreResp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK on multipart restore, got %d", restoreResp.StatusCode)
	}
}

func TestAutoTLSAndLANNetworkInfo(t *testing.T) {
	tlsCfg, fp, err := GenerateSelfSignedTLSConfig([]string{"192.168.1.50"})
	if err != nil {
		t.Fatalf("GenerateSelfSignedTLSConfig failed: %v", err)
	}
	if tlsCfg == nil || len(tlsCfg.Certificates) != 1 || fp == "" {
		t.Fatalf("invalid TLS config or empty fingerprint")
	}

	// Spin up an actual TLS httptest server with the generated config
	_, _, ts := setupTestServer(t, false)
	ts.Close()

	store, err := db.Open(context.Background(), ":memory:")
	if err != nil {
		t.Fatalf("db.Open failed: %v", err)
	}
	defer func() {
		_ = store.Close()
	}()

	srv := NewServer(store, Config{
		BindAddr:       "0.0.0.0",
		Port:           8765,
		TLSEnabled:     true,
		TLSFingerprint: fp,
	})
	defer srv.Close()

	netInfo := srv.Network()
	if !netInfo.LANMode || !netInfo.TLSEnabled || netInfo.Scheme != "https" {
		t.Fatalf("unexpected NetworkInfo: %+v", netInfo)
	}
	if !strings.Contains(netInfo.JoinQRSVG, "<svg ") {
		t.Error("expected JoinQRSVG to contain valid SVG")
	}

	tlsSrv := httptest.NewUnstartedServer(srv.Handler(nil))
	tlsSrv.TLS = tlsCfg
	tlsSrv.StartTLS()
	defer tlsSrv.Close()

	insecureClient := &http.Client{
		Transport: &http.Transport{
			TLSClientConfig: &tls.Config{InsecureSkipVerify: true},
		},
	}
	resp, err := insecureClient.Get(tlsSrv.URL + "/api/v1/health")
	if err != nil {
		t.Fatalf("HTTPS GET /api/v1/health failed: %v", err)
	}
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK over auto-TLS HTTPS, got %d", resp.StatusCode)
	}
}

func itoa(v int64) string {
	b, _ := json.Marshal(v)
	return string(b)
}
