package web

import (
	"embed"
	"io/fs"
)

//go:embed locales/*
var embeddedFS embed.FS

// Assets returns the embedded web filesystem containing locales (and static UI assets once added).
func Assets() fs.FS {
	return embeddedFS
}
