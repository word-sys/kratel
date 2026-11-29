package web

import (
	"embed"
	"io/fs"
)

//go:embed locales/* static/*
var embeddedFS embed.FS

// Assets returns the embedded web filesystem containing locales and static UI assets.
func Assets() fs.FS {
	return embeddedFS
}
