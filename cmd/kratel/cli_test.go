package main

import (
	"bytes"
	"context"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/word-sys/kratel/internal/backup"
)

func TestCLIVersionDemoVerifyAndBackup(t *testing.T) {
	ctx := context.Background()
	tmpDir := t.TempDir()
	dbFile := filepath.Join(tmpDir, "cli_test.db")
	snapFile := filepath.Join(tmpDir, "cli_backup.db")

	// 1. --version
	var out, errBuf bytes.Buffer
	code := run(ctx, []string{"--version"}, &out, &errBuf, nil)
	if code != 0 || !strings.Contains(out.String(), "Kratel (kratel)") {
		t.Fatalf("--version failed: code=%d out=%q err=%q", code, out.String(), errBuf.String())
	}

	// 2. --db <file> --demo --verify
	out.Reset()
	errBuf.Reset()
	code = run(ctx, []string{"--db", dbFile, "--demo", "--verify"}, &out, &errBuf, nil)
	if code != 0 {
		t.Fatalf("--demo --verify failed: code=%d out=%q err=%q", code, out.String(), errBuf.String())
	}
	if !strings.Contains(out.String(), "SQLite Integrity: ok") || !strings.Contains(out.String(), "balanced=true") {
		t.Fatalf("unexpected verify output: %q", out.String())
	}

	// 3. --db <file> --backup <snap.db>
	out.Reset()
	errBuf.Reset()
	code = run(ctx, []string{"--db", dbFile, "--backup", snapFile}, &out, &errBuf, nil)
	if code != 0 {
		t.Fatalf("--backup failed: code=%d out=%q err=%q", code, out.String(), errBuf.String())
	}
	snapBytes, err := os.ReadFile(snapFile)
	if err != nil {
		t.Fatalf("ReadFile(%q) failed: %v", snapFile, err)
	}
	if err := backup.ValidateSQLiteSnapshot(ctx, snapBytes); err != nil {
		t.Fatalf("CLI backup snapshot failed SQLite validation: %v", err)
	}
}

func TestCLIServerServesEmbeddedWebUIAndShutsDown(t *testing.T) {
	tmpDir := t.TempDir()
	dbFile := filepath.Join(tmpDir, "serve_test.db")

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	readyCh := make(chan string, 1)
	doneCh := make(chan int, 1)
	var out, errBuf bytes.Buffer

	go func() {
		doneCh <- run(ctx, []string{"--db", dbFile, "--port", "0", "--no-browser", "--demo"}, &out, &errBuf, readyCh)
	}()

	var baseURL string
	select {
	case baseURL = <-readyCh:
	case <-time.After(5 * time.Second):
		t.Fatalf("server failed to start in time; stderr=%s", errBuf.String())
	}

	// Verify embedded Web UI root index.html is served
	resp, err := http.Get(baseURL + "/")
	if err != nil {
		t.Fatalf("GET / failed: %v", err)
	}
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("GET / status=%d, want 200", resp.StatusCode)
	}

	// Verify embedded locale JSON is served
	locResp, err := http.Get(baseURL + "/locales/tr.json")
	if err != nil {
		t.Fatalf("GET /locales/tr.json failed: %v", err)
	}
	_ = locResp.Body.Close()
	if locResp.StatusCode != http.StatusOK {
		t.Fatalf("GET /locales/tr.json status=%d, want 200", locResp.StatusCode)
	}

	// Verify health API
	healthResp, err := http.Get(baseURL + "/api/v1/health")
	if err != nil {
		t.Fatalf("GET /api/v1/health failed: %v", err)
	}
	_ = healthResp.Body.Close()
	if healthResp.StatusCode != http.StatusOK {
		t.Fatalf("GET /api/v1/health status=%d, want 200", healthResp.StatusCode)
	}

	// Trigger graceful shutdown
	cancel()
	select {
	case exitCode := <-doneCh:
		if exitCode != 0 {
			t.Fatalf("expected clean exit code 0, got %d (stderr=%s)", exitCode, errBuf.String())
		}
	case <-time.After(5 * time.Second):
		t.Fatal("server did not shut down cleanly within timeout")
	}
}
