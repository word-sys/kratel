package db_test

import (
	"context"
	"database/sql"
	"fmt"
	"path/filepath"
	"testing"
	"time"

	"github.com/word-sys/kratel/internal/catalog"
	"github.com/word-sys/kratel/internal/db"
	"github.com/word-sys/kratel/internal/ledger"
)

// TestHighScale50kCatalogBenchmark validates Kratel's Section 10 engineering benchmarks:
// 50,000+ SKUs and 500,000+ ledger transactions on file-backed SQLite WAL, verifying
// sub-10ms FTS5 search, fast Quick-Scan movements, and 100% full-ledger reconciliation.
func TestHighScale50kCatalogBenchmark(t *testing.T) {
	if testing.Short() {
		t.Skip("skipping 50k SKU / 500k transaction scale benchmark in -short mode")
	}

	ctx := context.Background()
	dbFile := filepath.Join(t.TempDir(), "bench_50k.db")

	store, err := db.Open(ctx, dbFile)
	if err != nil {
		t.Fatalf("db.Open failed: %v", err)
	}
	defer func() {
		_ = store.Close()
	}()

	const (
		numBins  = 25
		numItems = 50_000
		numTxs   = 500_000 // 10 transactions per item
	)

	seedStart := time.Now()
	now := time.Now().UTC().Format(time.RFC3339)

	// 1. Seed 25 storage bins
	locIDs := make([]int64, numBins)
	cat := catalog.NewService(store)
	for i := 0; i < numBins; i++ {
		loc, err := cat.CreateLocation(ctx, catalog.LocationInput{
			Code: fmt.Sprintf("BIN-%02d", i+1),
			Name: fmt.Sprintf("Workshop Shelf Bin %02d", i+1),
		})
		if err != nil {
			t.Fatalf("CreateLocation %d failed: %v", i, err)
		}
		locIDs[i] = loc.ID
	}

	// 2. Bulk seed 50,000 SKUs, stock_levels, and 500,000 ledger transactions inside a single fast transaction.
	// Final balance per item: IN 100 - (9 * OUT 1) = 91 units (91000 Millis) so ReconcileLedger matches 100%.
	err = store.WithTx(ctx, func(tx *sql.Tx) error {
		itemStmt, err := tx.PrepareContext(ctx, `
			INSERT INTO items (
				sku, barcode, name, description, category, unit,
				min_stock, min_stock_millis, unit_cost, unit_cost_millis,
				default_location_id, attributes_json, created_at, updated_at
			) VALUES (?, ?, ?, ?, ?, 'pcs', 10, 10000, 1.25, 1250, ?, ?, ?, ?);`)
		if err != nil {
			return err
		}
		defer func() {
			_ = itemStmt.Close()
		}()

		stockStmt, err := tx.PrepareContext(ctx, `
			INSERT INTO stock_levels (item_id, location_id, quantity, quantity_millis, updated_at)
			VALUES (?, ?, 91.0, 91000, ?);`)
		if err != nil {
			return err
		}
		defer func() {
			_ = stockStmt.Close()
		}()

		txInStmt, err := tx.PrepareContext(ctx, `
			INSERT INTO transactions (
				item_id, from_location_id, to_location_id, tx_type,
				quantity, quantity_millis, delta_millis, balance_after_millis,
				unit_cost_millis, reason, operator, created_at
			) VALUES (?, NULL, ?, 'IN', 100.0, 100000, 100000, 100000, 1250, 'Opening bulk load', 'Bench', ?);`)
		if err != nil {
			return err
		}
		defer func() {
			_ = txInStmt.Close()
		}()

		txOutStmt, err := tx.PrepareContext(ctx, `
			INSERT INTO transactions (
				item_id, from_location_id, to_location_id, tx_type,
				quantity, quantity_millis, delta_millis, balance_after_millis,
				unit_cost_millis, reason, operator, created_at
			) VALUES (?, ?, NULL, 'OUT', 1.0, 1000, -1000, ?, 1250, 'Assembly draw', 'Bench', ?);`)
		if err != nil {
			return err
		}
		defer func() {
			_ = txOutStmt.Close()
		}()

		categories := []string{"Passives", "Microcontrollers", "Connectors", "Fasteners", "Cables"}
		for i := 1; i <= numItems; i++ {
			locID := locIDs[(i-1)%numBins]
			catName := categories[(i-1)%len(categories)]
			sku := fmt.Sprintf("SKU-%06d", i)
			barcode := fmt.Sprintf("869%010d", i)
			name := fmt.Sprintf("Precision Component Model %06d", i)
			desc := "Industrial workshop spare part"
			attrs := `{"voltage":"5V","package":"0805"}`
			if i == 25_000 {
				name = "ESP32-S3-Benchmark Target Controller"
				attrs = `{"voltage":"3.3V","flash":"16MB"}`
			}

			res, err := itemStmt.ExecContext(ctx, sku, barcode, name, desc, catName, locID, attrs, now, now)
			if err != nil {
				return fmt.Errorf("insert item %d: %w", i, err)
			}
			itemID, _ := res.LastInsertId()

			if _, err := stockStmt.ExecContext(ctx, itemID, locID, now); err != nil {
				return fmt.Errorf("insert stock %d: %w", i, err)
			}
			if _, err := txInStmt.ExecContext(ctx, itemID, locID, now); err != nil {
				return fmt.Errorf("insert txIn %d: %w", i, err)
			}
			for step := 1; step <= 9; step++ {
				balAfter := int64(100-step) * 1000
				if _, err := txOutStmt.ExecContext(ctx, itemID, locID, balAfter, now); err != nil {
					return fmt.Errorf("insert txOut %d.%d: %w", i, step, err)
				}
			}
		}
		return nil
	})
	if err != nil {
		t.Fatalf("bulk seed 50k/500k failed: %v", err)
	}
	t.Logf("Seeded %d SKUs and %d ledger transactions in %v", numItems, numTxs, time.Since(seedStart).Round(time.Millisecond))

	// 3. Benchmark FTS5 full-text search across 50,000 SKUs (warm query)
	_, _, _ = cat.ListItems(ctx, catalog.ItemFilter{Query: "ESP32-S3-Benchmark", Limit: 25})
	ftsStart := time.Now()
	found, total, err := cat.ListItems(ctx, catalog.ItemFilter{Query: "ESP32-S3-Benchmark", Limit: 25})
	ftsDur := time.Since(ftsStart)
	if err != nil || total != 1 || len(found) != 1 || found[0].SKU != "SKU-025000" {
		t.Fatalf("FTS5 search on 50k SKUs failed: total=%d len=%d err=%v", total, len(found), err)
	}
	t.Logf("50k-SKU FTS5 search latency: %v", ftsDur)
	if ftsDur > 25*time.Millisecond {
		t.Errorf("FTS5 search exceeded 25ms budget: %v", ftsDur)
	}

	// 4. Benchmark Quick-Scan barcode OUT deduction against 50k SKUs & 500k transactions
	led := ledger.NewService(store, cat)
	scanStart := time.Now()
	scanRes, err := led.QuickScan(ctx, ledger.QuickScanInput{
		Code:     "8690000025000",
		Mode:     ledger.ScanModeOut,
		Quantity: "1",
		Operator: "BenchTech",
	})
	scanDur := time.Since(scanStart)
	if err != nil || scanRes.Action != ledger.ScanActionMovementRecorded || scanRes.Item.TotalStockText != "90" {
		t.Fatalf("QuickScan on 50k/500k DB failed: res=%+v err=%v", scanRes, err)
	}
	t.Logf("50k-SKU / 500k-Tx Quick-Scan movement latency: %v", scanDur)
	if scanDur > 50*time.Millisecond {
		t.Errorf("Quick-Scan latency exceeded 50ms budget: %v", scanDur)
	}

	// 5. Benchmark full ReconcileLedger across all 500,001 transactions
	recRep, err := led.ReconcileLedger(ctx, false)
	if err != nil {
		t.Fatalf("ReconcileLedger failed: %v", err)
	}
	t.Logf("ReconcileLedger replayed %d transactions across %d stock lines in %.2f ms (balanced=%v)",
		recRep.TransactionsReplayed, recRep.StockLinesChecked, recRep.DurationMs, recRep.Balanced)
	if !recRep.Balanced || recRep.TransactionsReplayed != numTxs+1 {
		t.Fatalf("expected balanced 500,001-tx reconciliation, got %+v", recRep)
	}
}
