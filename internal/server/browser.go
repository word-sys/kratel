package server

import (
	"os"
	"os/exec"
	"runtime"
	"strings"
)

// HasDesktopDisplay reports whether the current host session has a graphical display available.
func HasDesktopDisplay() bool {
	if runtime.GOOS == "linux" || runtime.GOOS == "freebsd" || runtime.GOOS == "openbsd" {
		return strings.TrimSpace(os.Getenv("DISPLAY")) != "" ||
			strings.TrimSpace(os.Getenv("WAYLAND_DISPLAY")) != ""
	}
	return true
}

// OpenBrowser attempts to open targetURL in the user's default desktop browser asynchronously.
// Returns true if a launch command was started, or false on headless servers without a display.
func OpenBrowser(targetURL string) bool {
	if strings.TrimSpace(targetURL) == "" || !HasDesktopDisplay() {
		return false
	}

	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "linux", "freebsd", "openbsd":
		if _, err := exec.LookPath("xdg-open"); err != nil {
			return false
		}
		cmd = exec.Command("xdg-open", targetURL)
	case "darwin":
		cmd = exec.Command("open", targetURL)
	case "windows":
		cmd = exec.Command("rundll32", "url.dll,FileProtocolHandler", targetURL)
	default:
		return false
	}

	if err := cmd.Start(); err != nil {
		return false
	}
	go func() {
		_ = cmd.Wait()
	}()
	return true
}
