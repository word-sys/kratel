package main

import (
	"context"
	"crypto/tls"
	"errors"
	"flag"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/word-sys/kratel/internal/backup"
	"github.com/word-sys/kratel/internal/catalog"
	"github.com/word-sys/kratel/internal/db"
	"github.com/word-sys/kratel/internal/demo"
	"github.com/word-sys/kratel/internal/ledger"
	"github.com/word-sys/kratel/internal/server"
	"github.com/word-sys/kratel/internal/version"
	"github.com/word-sys/kratel/web"
)

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	code := run(ctx, os.Args[1:], os.Stdout, os.Stderr, nil)
	os.Exit(code)
}

func run(ctx context.Context, args []string, stdout, stderr io.Writer, readyAddrCh chan<- string) int {
	fs := flag.NewFlagSet("kratel", flag.ContinueOnError)
	fs.SetOutput(stderr)

	defaultDB := strings.TrimSpace(os.Getenv("KRATEL_DB"))
	if defaultDB == "" {
		defaultDB = version.DefaultDBFile
	}

	var (
		dbPath      string
		bindAddr    string
		port        int
		serveSpec   string
		lanMode     bool
		tlsAuto     bool
		noBrowser   bool
		seedDemo    bool
		verifyOnly  bool
		backupPath  string
		showVersion bool
	)

	fs.StringVar(&dbPath, "db", defaultDB, "Path to portable SQLite ledger database file")
	fs.StringVar(&bindAddr, "addr", "127.0.0.1", "HTTP bind address")
	fs.IntVar(&port, "port", version.DefaultPort, "HTTP server port (0 for ephemeral)")
	fs.StringVar(&serveSpec, "serve", "", "Serve on specified host:port (e.g. 0.0.0.0:8765 for LAN mode)")
	fs.BoolVar(&lanMode, "lan", false, "Bind to 0.0.0.0 for LAN multi-device access")
	fs.BoolVar(&tlsAuto, "tls-auto", false, "Enable automatic self-signed ECDSA TLS for LAN mobile camera scanning")
	fs.BoolVar(&noBrowser, "no-browser", false, "Do not automatically open the browser on startup")
	fs.BoolVar(&seedDemo, "demo", false, "Seed sample Electronics & Repair Workshop dataset if catalog is empty")
	fs.BoolVar(&verifyOnly, "verify", false, "Run SQLite integrity check & ledger reconciliation, then exit")
	fs.StringVar(&backupPath, "backup", "", "Create an online SQLite snapshot backup to this path, then exit")
	fs.BoolVar(&showVersion, "version", false, "Print Kratel version and exit")

	if err := fs.Parse(args); err != nil {
		if errors.Is(err, flag.ErrHelp) {
			return 0
		}
		return 2
	}

	if showVersion {
		_, _ = fmt.Fprintln(stdout, version.Get().String())
		return 0
	}

	portExplicit := false
	fs.Visit(func(f *flag.Flag) {
		if f.Name == "port" || f.Name == "serve" {
			portExplicit = true
		}
	})

	if lanMode {
		bindAddr = "0.0.0.0"
	}
	if strings.TrimSpace(serveSpec) != "" {
		host, parsedPort, ok := parseServeSpec(serveSpec, port)
		if !ok {
			_, _ = fmt.Fprintf(stderr, "invalid --serve value %q (expected host:port or host)\n", serveSpec)
			return 2
		}
		bindAddr = host
		port = parsedPort
	}

	// Open portable SQLite database (WAL + FTS5 + Foreign Keys)
	store, err := db.Open(ctx, dbPath)
	if err != nil {
		_, _ = fmt.Fprintf(stderr, "error opening database %q: %v\n", dbPath, err)
		return 1
	}
	defer func() {
		_ = store.Close()
	}()

	if seedDemo {
		seedRes, err := demo.SeedWorkshopDemo(ctx, store, false)
		if err != nil {
			_, _ = fmt.Fprintf(stderr, "error seeding demo dataset: %v\n", err)
			return 1
		}
		if !seedRes.AlreadySeeded {
			_, _ = fmt.Fprintf(stdout, "Seeded workshop demo: %d items, %d locations, %d kits, %d transactions.\n",
				seedRes.ItemsCreated, seedRes.LocationsCreated, seedRes.KitsCreated, seedRes.TransactionsCreated)
		}
	}

	if strings.TrimSpace(backupPath) != "" {
		bk := backup.NewService(store, "")
		snap, err := bk.CreateSnapshot(ctx, backupPath)
		if err != nil {
			_, _ = fmt.Fprintf(stderr, "backup failed: %v\n", err)
			return 1
		}
		_, _ = fmt.Fprintf(stdout, "Backup snapshot created: %s (%d bytes, sha256=%s)\n", snap.Path, snap.SizeBytes, snap.SHA256)
		return 0
	}

	if verifyOnly {
		return runVerifyCLI(ctx, store, stdout, stderr)
	}

	// Acquire TCP listener (auto-probing next free port if default port is busy)
	listener, actualPort, err := listenWithFallback(bindAddr, port, portExplicit)
	if err != nil {
		_, _ = fmt.Fprintf(stderr, "failed to bind %s:%d: %v\n", bindAddr, port, err)
		return 1
	}

	var (
		tlsConfig      *tls.Config
		tlsFingerprint string
	)
	if tlsAuto {
		tlsConfig, tlsFingerprint, err = server.GenerateSelfSignedTLSConfig(nil)
		if err != nil {
			_ = listener.Close()
			_, _ = fmt.Fprintf(stderr, "failed to generate auto-TLS certificate: %v\n", err)
			return 1
		}
		listener = tls.NewListener(listener, tlsConfig)
	}

	srv := server.NewServer(store, server.Config{
		BindAddr:       bindAddr,
		Port:           actualPort,
		TLSEnabled:     tlsAuto,
		TLSFingerprint: tlsFingerprint,
	})
	defer srv.Close()

	httpSrv := &http.Server{
		Handler:           srv.Handler(web.Assets()),
		ReadHeaderTimeout: 10 * time.Second,
	}

	netInfo := srv.Network()
	printBanner(stdout, store.Path(), netInfo)

	if readyAddrCh != nil {
		select {
		case readyAddrCh <- netInfo.LocalURL:
		default:
		}
	}

	if !noBrowser {
		server.OpenBrowser(netInfo.LocalURL)
	}

	errCh := make(chan error, 1)
	go func() {
		if err := httpSrv.Serve(listener); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errCh <- err
			return
		}
		errCh <- nil
	}()

	select {
	case <-ctx.Done():
		_, _ = fmt.Fprintln(stdout, "\nShutting down Kratel cleanly...")
		shutCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = httpSrv.Shutdown(shutCtx)
		return 0
	case serveErr := <-errCh:
		if serveErr != nil {
			_, _ = fmt.Fprintf(stderr, "server error: %v\n", serveErr)
			return 1
		}
		return 0
	}
}

func runVerifyCLI(ctx context.Context, store *db.Store, stdout, stderr io.Writer) int {
	health, err := store.CheckHealth(ctx)
	if err != nil {
		_, _ = fmt.Fprintf(stderr, "health check failed: %v\n", err)
		return 1
	}
	cat := catalog.NewService(store)
	led := ledger.NewService(store, cat)
	rec, err := led.ReconcileLedger(ctx, false)
	if err != nil {
		_, _ = fmt.Fprintf(stderr, "ledger reconciliation failed: %v\n", err)
		return 1
	}

	_, _ = fmt.Fprintf(stdout,
		"SQLite Integrity: %s (WAL=%s, FK=%v, FTS5=%v)\n"+
			"Ledger Reconciliation: balanced=%v, tx_replayed=%d, stock_lines=%d, mismatches=%d (%.2f ms)\n",
		health.IntegrityResult, health.Pragmas.JournalMode, health.Pragmas.ForeignKeys, health.FTS5Enabled,
		rec.Balanced, rec.TransactionsReplayed, rec.StockLinesChecked, rec.MismatchCount, rec.DurationMs,
	)
	if !health.Healthy || !rec.Balanced {
		return 1
	}
	return 0
}

func parseServeSpec(spec string, fallbackPort int) (string, int, bool) {
	s := strings.TrimSpace(spec)
	if s == "" {
		return "", fallbackPort, false
	}
	if !strings.Contains(s, ":") {
		return s, fallbackPort, true
	}
	host, portStr, err := net.SplitHostPort(s)
	if err != nil {
		return "", 0, false
	}
	if host == "" {
		host = "0.0.0.0"
	}
	p, err := strconv.Atoi(portStr)
	if err != nil || p < 0 || p > 65535 {
		return "", 0, false
	}
	return host, p, true
}

func listenWithFallback(addr string, preferredPort int, strict bool) (net.Listener, int, error) {
	if preferredPort == 0 || strict {
		ln, err := net.Listen("tcp", net.JoinHostPort(addr, strconv.Itoa(preferredPort)))
		if err != nil {
			return nil, 0, err
		}
		return ln, ln.Addr().(*net.TCPAddr).Port, nil
	}

	var lastErr error
	for offset := 0; offset < 50; offset++ {
		p := preferredPort + offset
		ln, err := net.Listen("tcp", net.JoinHostPort(addr, strconv.Itoa(p)))
		if err == nil {
			return ln, ln.Addr().(*net.TCPAddr).Port, nil
		}
		lastErr = err
	}
	return nil, 0, lastErr
}

func printBanner(w io.Writer, dbPath string, netInfo server.NetworkInfo) {
	_, _ = fmt.Fprintf(w, "\n  %s\n", version.Get().String())
	_, _ = fmt.Fprintf(w, "  Database : %s\n", dbPath)
	_, _ = fmt.Fprintf(w, "  Local UI : %s\n", netInfo.LocalURL)
	if netInfo.LANMode {
		for _, u := range netInfo.LANURLs {
			_, _ = fmt.Fprintf(w, "  LAN URL  : %s\n", u)
		}
		if netInfo.TLSEnabled {
			_, _ = fmt.Fprintf(w, "  TLS SHA256: %s\n", netInfo.TLSFingerprint)
		}
		if netInfo.JoinQRASCII != "" {
			_, _ = fmt.Fprintf(w, "\n  Scan QR from phone/tablet on the same Wi-Fi:\n%s\n", netInfo.JoinQRASCII)
		}
	}
	_, _ = fmt.Fprintln(w, "  Press Ctrl+C to stop.")
}
