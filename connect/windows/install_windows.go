package main

import (
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"time"
	"unsafe"
)

const run = `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`
const apps = `HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\SpicetubeConnect`

func quiet(program string, args ...string) error {
	c := exec.Command(program, args...)
	c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	return c.Run()
}

var silent bool // install.ps1 does the talking

func say(text string) {
	if silent {
		return
	}
	t, _ := syscall.UTF16PtrFromString(text)
	c, _ := syscall.UTF16PtrFromString("Spicetube")
	syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(t)), uintptr(unsafe.Pointer(c)), 0x40040) // information, on top of other windows
}

func appDir() string { return filepath.Join(os.Getenv("LOCALAPPDATA"), "Spicetube") }

func exists(path string) bool { _, err := os.Stat(path); return err == nil }

// In the browser install.ps1 added Spicetube to
func openMusic() {
	chosen, _ := os.ReadFile(filepath.Join(appDir(), "browser"))
	name := strings.TrimSpace(string(chosen))
	switch name {
	case "edge":
		name = "msedge"
	case "brave", "vivaldi", "opera":
	default:
		name = "chrome"
	}
	quiet("cmd", "/c", "start", "", name, "https://music.youtube.com/")
}

// Opening the downloaded file installs it: it copies itself to a folder of its own, starts from there at every login, and can be removed in Settings > Apps.
// No administrator rights are needed. Returns true when there is nothing left to do.
func install() bool {
	command := ""
	if len(os.Args) > 1 {
		command = os.Args[1]
	}
	silent = os.Getenv("SPICETUBE_QUIET") != ""
	me, _ := os.Executable()
	dir := filepath.Join(os.Getenv("LOCALAPPDATA"), "Spicetube Connect")
	target := filepath.Join(dir, "SpicetubeConnect.exe")
	stopOthers := func() {
		quiet("taskkill", "/F", "/IM", "SpicetubeConnect.exe", "/FI", fmt.Sprintf("PID ne %d", os.Getpid()))
		time.Sleep(500 * time.Millisecond)
	}
	if command == "uninstall" {
		stopOthers()
		os.RemoveAll(appDir())
		for _, link := range shortcuts() {
			os.Remove(link)
		}
		quiet("reg", "delete", run, "/v", "SpicetubeConnect", "/f")
		quiet("reg", "delete", apps, "/f")
		say("Spicetube's files were removed. If it's still listed on your browser's extensions page, press Remove there.")
		c := exec.Command("cmd")
		c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CmdLine: `cmd /c ping -n 3 127.0.0.1 >nul & rmdir /s /q "` + dir + `"`} // this file can't be deleted while it runs
		c.Dir = os.TempDir()
		c.Start()
		return true
	}
	if strings.EqualFold(me, target) {
		return false
	}
	stopOthers()
	name := "Spicetube Connect"
	if exists(filepath.Join(appDir(), "extension")) {
		name = "Spicetube"
	}
	err := os.MkdirAll(dir, 0o755)
	if err == nil {
		err = copyFile(me, target)
	}
	if err == nil {
		err = quiet("reg", "add", run, "/v", "SpicetubeConnect", "/t", "REG_SZ", "/d", `"`+target+`"`, "/f")
	}
	if err == nil {
		for k, v := range map[string]string{"DisplayName": name, "Publisher": "Spicetube", "DisplayVersion": "1.0", "InstallLocation": dir, "UninstallString": `"` + target + `" uninstall`} {
			quiet("reg", "add", apps, "/v", k, "/t", "REG_SZ", "/d", v, "/f")
		}
		err = exec.Command(target).Start()
	}
	if err != nil {
		say("Couldn't install Spicetube Connect: " + err.Error())
		os.Exit(1)
	} else {
		say("Spicetube Connect is installed and starts by itself from now on.\n\nIf Windows asks about network access, allow it. Then open YouTube Music on your phone, on the same Wi-Fi, tap Cast and choose this computer.")
	}
	return true
}

// Asked for in YouTube Music. Does the same as Settings > Apps, without its message, once the browser has its answer.
func uninstallSoon() bool {
	me, _ := os.Executable()
	if !strings.EqualFold(me, filepath.Join(os.Getenv("LOCALAPPDATA"), "Spicetube Connect", "SpicetubeConnect.exe")) {
		return false
	}
	time.AfterFunc(time.Second, func() {
		c := exec.Command(me, "uninstall") // it stops this one
		c.Env = append(os.Environ(), "SPICETUBE_QUIET=1")
		c.Dir = os.TempDir()
		c.Start()
	})
	return true
}

func copyFile(from, to string) error {
	in, err := os.Open(from)
	if err != nil {
		return err
	}
	defer in.Close()
	out, err := os.Create(to)
	if err != nil {
		return err
	}
	if _, err = io.Copy(out, in); err != nil {
		out.Close()
		return err
	}
	return out.Close()
}

// Made by older versions of ../../install/install.ps1
func shortcuts() []string {
	return []string{filepath.Join(os.Getenv("APPDATA"), "Microsoft", "Windows", "Start Menu", "Programs", "Spicetube.lnk")}
}
