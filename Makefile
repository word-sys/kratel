APP := kratel
PKG := ./cmd/kratel
VERSION ?= 1.0.0
COMMIT := $(shell git rev-parse --short HEAD 2>/dev/null || echo "dev")
BUILD_DATE := $(shell date -u +"%Y-%m-%dT%H:%M:%SZ")
LDFLAGS := -s -w -X github.com/word-sys/kratel/internal/version.Version=$(VERSION) -X github.com/word-sys/kratel/internal/version.Commit=$(COMMIT) -X github.com/word-sys/kratel/internal/version.BuildDate=$(BUILD_DATE)

.PHONY: all build run demo test test-race bench cross-build clean

all: build

build:
	CGO_ENABLED=0 go build -ldflags="$(LDFLAGS)" -o $(APP) $(PKG)
	@ls -lh $(APP)

run: build
	./$(APP)

demo: build
	./$(APP) --demo

test:
	go test -short ./internal/... ./cmd/... ./web/...

test-race:
	go test -race -short ./internal/... ./cmd/...

bench:
	go test -v ./internal/db -run TestHighScale50kCatalogBenchmark

cross-build:
	@mkdir -p dist
	CGO_ENABLED=0 GOOS=linux   GOARCH=amd64 go build -ldflags="$(LDFLAGS)" -o dist/$(APP)-linux-amd64 $(PKG)
	CGO_ENABLED=0 GOOS=linux   GOARCH=arm64 go build -ldflags="$(LDFLAGS)" -o dist/$(APP)-linux-arm64 $(PKG)
	CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -ldflags="$(LDFLAGS)" -o dist/$(APP)-windows-amd64.exe $(PKG)
	CGO_ENABLED=0 GOOS=darwin  GOARCH=amd64 go build -ldflags="$(LDFLAGS)" -o dist/$(APP)-darwin-amd64 $(PKG)
	CGO_ENABLED=0 GOOS=darwin  GOARCH=arm64 go build -ldflags="$(LDFLAGS)" -o dist/$(APP)-darwin-arm64 $(PKG)
	@ls -lh dist/

clean:
	rm -rf $(APP) $(APP).exe dist/ *.db *.db-wal *.db-shm
