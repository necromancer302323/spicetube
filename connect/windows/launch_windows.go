package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"syscall"
	"time"
)

// Same as ../../install/launcher.sh: opens YouTube Music in an ordinary browser tab, with Spicetube loaded. It has its own settings there: the usual ones are never touched.
// The browser forgets an extension loaded this way when it quits, so this runs at every start. Settings and the Google sign-in stay in Profile.
const music = "https://music.youtube.com/"

func appDir() string { return filepath.Join(os.Getenv("LOCALAPPDATA"), "Spicetube") }

func exists(path string) bool { _, err := os.Stat(path); return err == nil }

// The same list is in ../../install/install.ps1
var browsers = [][2]string{
	{"chrome", `Google\Chrome\Application\chrome.exe`}, {"edge", `Microsoft\Edge\Application\msedge.exe`},
	{"brave", `BraveSoftware\Brave-Browser\Application\brave.exe`}, {"vivaldi", `Vivaldi\Application\vivaldi.exe`}, {"opera", `Programs\Opera\opera.exe`},
}

// The browser install.ps1 picked, or else the first one there is that is new enough
func findBrowser() (name, path string) {
	chosen, _ := os.ReadFile(filepath.Join(appDir(), "browser"))
	for _, b := range browsers {
		for _, base := range []string{"ProgramFiles", "ProgramW6432", "ProgramFiles(x86)", "LOCALAPPDATA"} {
			exe := filepath.Join(os.Getenv(base), b[1])
			if os.Getenv(base) == "" || !exists(exe) {
				continue
			}
			ok := b[0] == "vivaldi" || b[0] == "opera" // they count their versions differently
			versions, _ := filepath.Glob(filepath.Join(filepath.Dir(exe), "[0-9]*"))
			for _, v := range versions {
				major, _ := strconv.Atoi(strings.Split(filepath.Base(v), ".")[0])
				ok = ok || major >= 138
			}
			if ok && b[0] == strings.TrimSpace(string(chosen)) {
				return b[0], exe
			}
			if ok && path == "" {
				name, path = b[0], exe
			}
		}
	}
	return
}

// Chrome's cookie file keeps the site, sometimes the site it was used on, and the name next to each other, followed by the encrypted value. Only their presence is checked.
var signedInCookie = regexp.MustCompile(`\.youtube\.com(https://youtube\.com)?SIDv[0-9]{2}`)

func signedIn(profile string) bool {
	b, _ := os.ReadFile(filepath.Join(profile, "Default", "Network", "Cookies"))
	return signedInCookie.Match(b)
}

// The last step of a sign-in is this page, which signs in YouTube. Every visit has another address. Chrome writes its history every 10 seconds,
// and unlike the cookies it can be read while Chrome runs.
var signInPage = regexp.MustCompile(`https://accounts\.youtube\.com/accounts/SetSID\?[!-~]{8,}`)

func signIns(profile string) map[string]bool {
	b, _ := os.ReadFile(filepath.Join(profile, "Default", "History"))
	found := map[string]bool{}
	for _, url := range signInPage.FindAll(b, -1) {
		found[string(url)] = true
	}
	return found
}

func launch() {
	name, chrome := findBrowser()
	profile := filepath.Join(appDir(), "Profile")
	if name != "chrome" {
		profile += "-" + name // browsers can't share one
	}
	if chrome == "" {
		say("Spicetube needs a newer browser: Chrome, Edge or Brave 138 or later, Vivaldi or Opera. Install or update one, then open Spicetube again.")
		quiet("cmd", "/c", "start", "", "https://www.google.com/chrome/")
		return
	}
	os.MkdirAll(profile, 0o755)
	run := func(args ...string) *exec.Cmd {
		args = append([]string{"--user-data-dir=" + profile, "--no-first-run", "--no-default-browser-check"}, args...)
		return exec.Command(chrome, append(args, strings.Fields(os.Getenv("SPICETUBE_CHROME_ARGS"))...)...) // the variable is for tests
	}
	if exists(filepath.Join(profile, "lockfile")) { // already open: another tab is enough. Chrome deletes this file when it quits.
		run(music).Run()
		return
	}
	// Google doesn't allow signing in while an extension is loaded this way, so that happens first, without Spicetube
	if os.Getenv("SPICETUBE_NO_SIGNIN") == "" && !signedIn(profile) {
		before := signIns(profile)
		c := run("https://accounts.google.com/ServiceLogin?service=youtube&continue=" + music)
		if c.Start() == nil {
			done := make(chan struct{})
			go func() { c.Wait(); close(done) }()
			closed := func(wait time.Duration) bool {
				select {
				case <-done:
					return true
				case <-time.After(wait):
					return false
				}
			}
			// Goes on by itself after signing in. Closing that window starts Spicetube without signing in.
			for !closed(time.Second) {
				finished := false
				for url := range signIns(profile) {
					finished = finished || !before[url]
				}
				if !finished {
					continue
				}
				closed(2 * time.Second)
				quiet("taskkill", "/PID", strconv.Itoa(c.Process.Pid)) // asks it to close, so it saves the sign-in
				if !closed(10 * time.Second) {
					quiet("taskkill", "/F", "/T", "/PID", strconv.Itoa(c.Process.Pid))
					<-done
				}
				break
			}
		}
	}
	// Chrome takes commands on one pipe and answers on the other. No other program can reach them.
	fail := func(why string) { say("Spicetube couldn't start. Install it again from the website. (" + why + ")") }
	in, toChrome, err1 := os.Pipe()
	fromChrome, out, err2 := os.Pipe()
	if err1 != nil || err2 != nil {
		fail("no pipe")
		return
	}
	hin, hout := syscall.Handle(in.Fd()), syscall.Handle(out.Fd())
	for _, h := range []syscall.Handle{hin, hout} {
		syscall.SetHandleInformation(h, syscall.HANDLE_FLAG_INHERIT, 1)
	}
	c := run("--no-startup-window", "--remote-debugging-pipe", fmt.Sprintf("--remote-debugging-io-pipes=%d,%d", hin, hout), "--enable-unsafe-extension-debugging")
	c.SysProcAttr = &syscall.SysProcAttr{AdditionalInheritedHandles: []syscall.Handle{hin, hout}}
	if err := c.Start(); err != nil {
		fail(err.Error())
		return
	}
	in.Close()
	out.Close()
	command, _ := json.Marshal(map[string]any{"id": 1, "method": "Extensions.loadUnpacked", "params": map[string]string{"path": filepath.Join(appDir(), "extension")}})
	toChrome.Write(append(command, 0))
	answer := make(chan string, 1)
	go func() {
		var all []byte
		b := make([]byte, 4096)
		for first := true; ; {
			n, err := fromChrome.Read(b) // keeps reading, so the pipe never fills up
			all = append(all, b[:n]...)
			if first && (err != nil || bytes.IndexByte(all, 0) >= 0) {
				first = false
				answer <- string(bytes.TrimRight(all, "\x00"))
			}
			if err != nil {
				return
			}
			if !first {
				all = nil
			}
		}
	}()
	reply := "The browser gave no answer"
	select {
	case reply = <-answer:
	case <-time.After(30 * time.Second):
	}
	if !strings.Contains(reply, `"result"`) {
		c.Process.Kill()
		fail(reply)
		return
	}
	run(music).Run()
	c.Wait() // Chrome quits when this program does, because the pipes close
}
