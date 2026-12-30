// Spicetube Connect for Windows. Does the same as ../main.swift: it lets phones on the same network find this computer under Cast in YouTube Music,
// and hands the phone's one-time pairing code to Spicetube.
package main

import (
	"bytes"
	"crypto/rand"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
)

const lanPort = 38520  // phones
const pagePort = 38521 // Spicetube, only from this computer. Also in sw.js and manifest.json

var name, id string

// ---- Codes on their way to Spicetube
var mu sync.Mutex
var codes = []string{}
var arrived = make(chan struct{})
var waiting int
var seen, opened time.Time

func received(code string) {
	mu.Lock()
	defer mu.Unlock()
	codes = append(codes[max(0, len(codes)-4):], code)
	close(arrived)
	arrived = make(chan struct{})
	if waiting > 0 || time.Since(seen) < 3*time.Second || time.Since(opened) < 30*time.Second || os.Getenv("SPICETUBE_NO_OPEN") != "" {
		return
	}
	opened = time.Now()
	openMusic()
}

// Answers when there is a code, or after 20 seconds. Chrome stops the extension's worker after 30.
func poll(hold bool) []byte {
	mu.Lock()
	if hold && len(codes) == 0 {
		waiting++
		c := arrived
		mu.Unlock()
		select {
		case <-c:
		case <-time.After(20 * time.Second):
		}
		mu.Lock()
		waiting--
	}
	defer mu.Unlock()
	seen = time.Now()
	out, _ := json.Marshal(map[string]any{"name": name, "blocked": false, "codes": codes})
	codes = []string{}
	return out
}

// Browsers always say which website a request comes from
func fromWebsite(r *http.Request) bool {
	origin := r.Header.Get("Origin")
	return strings.HasPrefix(origin, "http") || strings.HasPrefix(origin, "file:") || origin == "null"
}

// For Spicetube. Violentmonkey in Firefox sends no origin, so the userscript adds X-Spicetube, which a website can't send without asking first.
func page(w http.ResponseWriter, r *http.Request) {
	if r.Method != "POST" || (r.URL.Path != "/poll" && r.URL.Path != "/hello" && r.URL.Path != "/uninstall") || !(strings.HasPrefix(r.Header.Get("Origin"), "chrome-extension://") || (!fromWebsite(r) && r.Header.Get("X-Spicetube") == "1")) || r.Host != fmt.Sprintf("127.0.0.1:%d", pagePort) {
		http.Error(w, "Not allowed", 403)
		return
	}
	if r.URL.Path == "/uninstall" {
		if !uninstallSoon() {
			http.Error(w, "Not installed", 409)
		}
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.Write(poll(r.URL.Path == "/poll"))
}

var goodCode = regexp.MustCompile(`^[A-Za-z0-9_-]{1,100}$`)

func phone(w http.ResponseWriter, r *http.Request) {
	if fromWebsite(r) {
		http.Error(w, "Not allowed", 403)
		return
	}
	base := "http://" + r.Context().Value(http.LocalAddrContextKey).(net.Addr).String()
	w.Header().Set("Content-Type", "application/xml; charset=utf-8")
	switch r.Method + " " + r.URL.Path {
	case "GET /device.xml":
		var safe bytes.Buffer
		xml.EscapeText(&safe, []byte(name))
		w.Header().Set("Application-URL", base+"/apps")
		fmt.Fprintf(w, `<?xml version="1.0"?>
<root xmlns="urn:schemas-upnp-org:device-1-0"><specVersion><major>1</major><minor>0</minor></specVersion><URLBase>%s</URLBase><device><deviceType>urn:dial-multiscreen-org:device:dial:1</deviceType><friendlyName>%s</friendlyName><manufacturer>Spicetube</manufacturer><modelName>PC</modelName><UDN>uuid:%s</UDN><serviceList><service><serviceType>urn:dial-multiscreen-org:service:dial:1</serviceType><serviceId>urn:dial-multiscreen-org:serviceId:dial</serviceId><controlURL>/none</controlURL><eventSubURL>/none</eventSubURL><SCPDURL>/none</SCPDURL></service></serviceList></device></root>`, base, safe.String(), id)
	case "GET /apps/YouTube":
		io.WriteString(w, `<?xml version="1.0" encoding="UTF-8"?>
<service xmlns="urn:dial-multiscreen-org:schemas:dial" dialVer="1.7"><name>YouTube</name><options allowStop="false"/><state>running</state><link rel="run" href="1"/></service>`)
	case "POST /apps/YouTube":
		body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 4096))
		form, _ := url.ParseQuery(string(body))
		// The YouTube Music app says it is the YouTube app with the topic "music". The YouTube app itself isn't supported.
		if err != nil || !goodCode.MatchString(form.Get("pairingCode")) || (form.Get("theme") != "m" && form.Get("topic") != "music") {
			http.Error(w, "Not supported", 503)
			return
		}
		received(form.Get("pairingCode"))
		w.Header().Set("Location", base+"/apps/YouTube/1")
	default:
		http.NotFound(w, r)
	}
}

func serve(host string, port int, h http.HandlerFunc) {
	l, err := net.Listen("tcp4", fmt.Sprintf("%s:%d", host, port))
	if err != nil {
		fmt.Println("Already running, or the port is in use:", err)
		os.Exit(1)
	}
	s := &http.Server{Handler: h, ReadTimeout: 10 * time.Second, WriteTimeout: 40 * time.Second, IdleTimeout: 10 * time.Second, MaxHeaderBytes: 8192}
	go s.Serve(l)
}

// ---- Being found
var group = &net.UDPAddr{IP: net.IPv4(239, 255, 255, 250), Port: 1900}

func answer(c *net.UDPConn) {
	buffer := make([]byte, 2048)
	for {
		n, from, err := c.ReadFromUDP(buffer)
		if err != nil {
			if strings.Contains(err.Error(), "closed") {
				return
			}
			time.Sleep(100 * time.Millisecond) // Windows reports it here when an earlier answer didn't arrive
			continue
		}
		lines, st := strings.Split(string(buffer[:n]), "\r\n"), ""
		for _, l := range lines {
			if len(l) > 3 && strings.EqualFold(l[:3], "st:") {
				st = strings.TrimSpace(l[3:])
			}
		}
		if !strings.HasPrefix(lines[0], "M-SEARCH") || (st != "urn:dial-multiscreen-org:service:dial:1" && st != "urn:dial-multiscreen-org:device:dial:1" && st != "upnp:rootdevice" && st != "ssdp:all") {
			continue
		}
		probe, err := net.DialUDP("udp4", nil, from) // which of this computer's addresses the phone can reach
		if err != nil {
			continue
		}
		here := probe.LocalAddr().(*net.UDPAddr).IP
		probe.Close()
		fmt.Fprintf(writer{c, from}, "HTTP/1.1 200 OK\r\nCACHE-CONTROL: max-age=1800\r\nEXT:\r\nLOCATION: http://%s:%d/device.xml\r\nSERVER: Windows UPnP/1.1 Spicetube/1\r\nST: %s\r\nUSN: uuid:%s::%s\r\nBOOTID.UPNP.ORG: 1\r\nCONFIGID.UPNP.ORG: 1\r\n\r\n", here, lanPort, st, id, st)
	}
}

type writer struct {
	c  *net.UDPConn
	to *net.UDPAddr
}

func (w writer) Write(b []byte) (int, error) { return w.c.WriteToUDP(b, w.to) }

func main() {
	if install() {
		return
	}
	name, _ = os.Hostname()
	if n := os.Getenv("SPICETUBE_NAME"); n != "" {
		name = n
	}
	dir, _ := os.UserConfigDir()
	file := filepath.Join(dir, "Spicetube", "connect-id")
	if b, err := os.ReadFile(file); err == nil && len(b) == 36 {
		id = string(b)
	} else {
		b := make([]byte, 16)
		rand.Read(b)
		id = fmt.Sprintf("%x-%x-%x-%x-%x", b[:4], b[4:6], b[6:8], b[8:10], b[10:])
		os.MkdirAll(filepath.Dir(file), 0o755)
		os.WriteFile(file, []byte(id), 0o600)
	}
	serve("127.0.0.1", pagePort, page)
	serve("", lanPort, phone)
	// Again and again, because the computer can move to another network
	open := map[string]*net.UDPConn{}
	for {
		now := map[string]bool{}
		list, _ := net.Interfaces()
		for _, i := range list {
			if i.Flags&net.FlagUp == 0 || i.Flags&net.FlagMulticast == 0 || i.Flags&net.FlagLoopback != 0 {
				continue
			}
			addrs, _ := i.Addrs()
			for _, a := range addrs {
				if n, ok := a.(*net.IPNet); !ok || n.IP.To4() == nil {
					continue
				}
				key := i.Name + " " + a.String()
				now[key] = true
				if open[key] == nil {
					if c, err := net.ListenMulticastUDP("udp4", &i, group); err == nil {
						open[key] = c
						go answer(c)
					}
				}
			}
		}
		for key, c := range open {
			if !now[key] {
				c.Close()
				delete(open, key)
			}
		}
		time.Sleep(15 * time.Second)
	}
}
