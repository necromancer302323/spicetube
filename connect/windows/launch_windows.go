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

// Same as ../../install/launcher.sh: opens YouTube Music in a Chrome window of its own, with Spicetube loaded. The usual Chrome is never touched.
// Chrome forgets an extension loaded this way when it quits, so this runs at every start. Settings and the Google sign-in stay in Profile.
const music = "https://music.youtube.com/"

func appDir() string { return filepath.Join(os.Getenv("LOCALAPPDATA"), "Spicetube") }

func exists(path string) bool { _, err := os.Stat(path); return err == nil }

func chromePath() string {
	for _, base := range []string{"ProgramFiles", "ProgramW6432", "ProgramFiles(x86)", "LOCALAPPDATA"} {
		dir := filepath.Join(os.Getenv(base), "Google", "Chrome", "Application")
		versions, _ := filepath.Glob(filepath.Join(dir, "[0-9]*"))
		for _, v := range versions {
			if major, _ := strconv.Atoi(strings.Split(filepath.Base(v), ".")[0]); major >= 138 && exists(filepath.Join(dir, "chrome.exe")) {
				return filepath.Join(dir, "chrome.exe")
			}
		}
	}
	return ""
}

// Chrome's cookie file keeps the site, sometimes the site it was used on, and the name next to each other, followed by the encrypted value. Only their presence is checked.
var signedInCookie = regexp.MustCompile(`\.youtube\.com(https://youtube\.com)?SIDv[0-9]{2}`)

func signedIn(profile string) bool {
	b, _ := os.ReadFile(filepath.Join(profile, "Default", "Network", "Cookies"))
	return signedInCookie.Match(b)
}

func launch() {
	profile, chrome := filepath.Join(appDir(), "Profile"), chromePath()
	if chrome == "" {
		say("Spicetube needs Google Chrome 138 or newer. Install or update Chrome, then open Spicetube again.")
		quiet("cmd", "/c", "start", "", "https://www.google.com/chrome/")
		return
	}
	os.MkdirAll(profile, 0o755)
	run := func(args ...string) *exec.Cmd {
		args = append([]string{"--user-data-dir=" + profile, "--no-first-run", "--no-default-browser-check"}, args...)
		return exec.Command(chrome, append(args, strings.Fields(os.Getenv("SPICETUBE_CHROME_ARGS"))...)...) // the variable is for tests
	}
	if exists(filepath.Join(profile, "lockfile")) { // already open: another window is enough. Chrome deletes this file when it quits.
		run("--app=" + music).Run()
		return
	}
	// Google doesn't allow signing in while an extension is loaded this way, so that happens first, in plain Chrome
	if os.Getenv("SPICETUBE_NO_SIGNIN") == "" && !signedIn(profile) {
		c := run("--app=https://accounts.google.com/ServiceLogin?service=youtube&continue=" + music)
		if c.Start() == nil {
			done := make(chan struct{})
			go func() { c.Wait(); close(done) }()
			time.Sleep(2 * time.Second)
			say("Sign in to Google in the window that just opened. When you see YouTube Music, come back and click OK, and Spicetube starts.\n\nTo use it without signing in, just click OK.")
			quiet("taskkill", "/PID", strconv.Itoa(c.Process.Pid)) // asks it to close, so it saves the sign-in
			select {
			case <-done:
			case <-time.After(10 * time.Second):
				quiet("taskkill", "/F", "/T", "/PID", strconv.Itoa(c.Process.Pid))
				<-done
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
	reply := "Chrome gave no answer"
	select {
	case reply = <-answer:
	case <-time.After(30 * time.Second):
	}
	if !strings.Contains(reply, `"result"`) {
		c.Process.Kill()
		fail(reply)
		return
	}
	run("--app=" + music).Run()
	c.Wait() // Chrome quits when this program does, because the pipes close
}
