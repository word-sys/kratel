package web

import (
	"embed"
	"io/fs"
)

//go:embed index.html locales/* static/*
var embeddedFS embed.FS

// Assets returns the embedded offline Web UI filesystem (index.html, static CSS/JS, and locales).
func Assets() fs.FS {
	return embeddedFS
}
