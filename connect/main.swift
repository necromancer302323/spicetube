// Spicetube Connect. Lets phones on the same Wi-Fi find this Mac under Cast in YouTube Music, which a Chrome extension can't do by itself.
// It answers "any devices here?" (SSDP), and hands the phone's one-time pairing code to Spicetube (DIAL). Everything after that is in extension/custom/phoneSync.js.
import Foundation

let lanPort: UInt16 = 38520 // phones
let pagePort: UInt16 = 38521 // Spicetube, only from this Mac. Also in sw.js and manifest.json
let group = "239.255.255.250"
setvbuf(stdout, nil, _IOLBF, 0)
signal(SIGPIPE, SIG_IGN)
func log(_ s: String) { print(Date().formatted(date: .omitted, time: .standard), s) }
func die(_ s: String) -> Never { log(s); exit(1) }
func xml(_ s: String) -> String { s.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;").replacingOccurrences(of: ">", with: "&gt;") }

let name = ProcessInfo.processInfo.environment["SPICETUBE_NAME"] ?? Host.current().localizedName ?? "Mac"
let id: String = {
  if let old = UserDefaults.standard.string(forKey: "id") { return old }
  let new = UUID().uuidString.lowercased(); UserDefaults.standard.set(new, forKey: "id"); return new
}()

// ---- Codes on their way to Spicetube
let lock = NSCondition()
var codes: [String] = [], waiting = 0, seen = Date.distantPast, opened = Date.distantPast, blocked = false

func received(_ code: String) {
  lock.lock(); defer { lock.unlock() }
  if waiting == 0, seen.timeIntervalSinceNow < -3, let word = UserDefaults.standard.string(forKey: "safari") { return Thread { tellSafari(code, word) }.start() }
  codes = codes.suffix(4) + [code]
  lock.broadcast()
  if waiting > 0 || seen.timeIntervalSinceNow > -3 || opened.timeIntervalSinceNow > -30 || ProcessInfo.processInfo.environment["SPICETUBE_NO_OPEN"] != nil { return }
  opened = Date()
  log("Opening YouTube Music")
  let p = Process(); p.executableURL = URL(fileURLWithPath: "/bin/sh")
  p.arguments = ["-c", "open -a 'YouTube Music' 2>/dev/null || open -a 'Google Chrome' https://music.youtube.com/"]
  try? p.run()
}
/// Answers when there is a code, or after 20 seconds. Chrome stops the extension's worker after 30.
func poll(hold: Bool) -> String {
  lock.lock(); defer { lock.unlock() }
  waiting += 1
  let end = Date().addingTimeInterval(20), was = blocked
  while hold, codes.isEmpty, blocked == was, lock.wait(until: end) {}
  waiting -= 1; seen = Date()
  let data = try! JSONSerialization.data(withJSONObject: ["name": name, "blocked": blocked, "codes": codes])
  codes = []
  return String(decoding: data, as: UTF8.self)
}

// ---- Safari. Its scripts can't reach this program, so the code goes through YouTube's cast service: this joins Spicetube's player for a moment, with the code as its name.
// It finds the player with a secret word that both keep. Phone Sync in Safari gets the word once from the page /safari below, and registers its player under it.
func youtube(_ path: String, _ query: [String: String], _ form: [String: String]) -> String? {
  func encode(_ d: [String: String]) -> String { d.map { "\($0)=\($1.addingPercentEncoding(withAllowedCharacters: .alphanumerics)!)" }.joined(separator: "&") }
  var r = URLRequest(url: URL(string: "https://www.youtube.com/api/lounge/\(path)?\(encode(query))")!, timeoutInterval: 10), out: String?
  r.httpMethod = "POST"; r.httpBody = Data(encode(form).utf8); r.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
  let done = DispatchSemaphore(value: 0)
  URLSession.shared.dataTask(with: r) { data, answer, _ in
    if (answer as? HTTPURLResponse)?.statusCode == 200, let data { out = String(decoding: data, as: UTF8.self) }
    done.signal()
  }.resume()
  done.wait()
  return out
}
func tellSafari(_ code: String, _ word: String) {
  for i in 0..<12 {
    if let found = youtube("pairing/get_screen", [:], ["pairing_code": word]), let screen = (try? JSONSerialization.jsonObject(with: Data(found.utf8)) as? [String: Any])?["screen"] as? [String: Any], let token = screen["loungeToken"] as? String {
      let me = ["device": "REMOTE_CONTROL", "id": UUID().uuidString.lowercased(), "name": "spicetube-code:\(code)", "app": "ytm-ios", "theme": "m", "mdxVersion": "3", "loungeIdToken": token, "VER": "8", "v": "2", "t": "1"]
      if let hello = youtube("bc/bind", me.merging(["RID": "1", "CVER": "1"]) { $1 }, ["count": "0"]) {
        func part(_ letter: String) -> String { hello.components(separatedBy: "[\"\(letter)\",\"").dropFirst().first?.components(separatedBy: "\"").first ?? "" }
        _ = youtube("bc/bind", me.merging(["RID": "2", "SID": part("c"), "gsessionid": part("S"), "TYPE": "terminate"]) { $1 }, ["count": "0"])
        if hello.contains("LOUNGE_SCREEN") { return log("Told Safari") } // the player is there
      }
    }
    if i == 0, ProcessInfo.processInfo.environment["SPICETUBE_NO_OPEN"] == nil {
      log("Opening YouTube Music in Safari")
      let p = Process(); p.executableURL = URL(fileURLWithPath: "/usr/bin/open"); p.arguments = ["-a", "Safari", "https://music.youtube.com/"]; try? p.run()
    }
    sleep(3)
  }
  log("Safari didn't answer")
}
/// Phone Sync opens this page in a small window. The browser only delivers the word if YouTube Music opened it.
func safariPage() -> Response {
  let word = UserDefaults.standard.string(forKey: "safari") ?? UUID().uuidString.lowercased()
  UserDefaults.standard.set(word, forKey: "safari")
  let message = String(decoding: try! JSONSerialization.data(withJSONObject: ["spicetubeConnect": word, "name": name]), as: UTF8.self).replacingOccurrences(of: "<", with: "\\u003c")
  return Response(type: "text/html", headers: "X-Frame-Options: DENY\r\nCache-Control: no-store\r\n", body: """
  <!doctype html><title>Spicetube Connect</title><body style="font:16px system-ui;padding:24px;color-scheme:light dark"><p id="p">Spicetube Connect is running. To use it, press Connect this Mac under Phone Sync in YouTube Music.</p>
  <script>if (opener) { opener.postMessage(\(message), "https://music.youtube.com"); p.textContent = "You can close this window."; setTimeout(close, 300); }</script>
  """)
}

let home = ProcessInfo.processInfo.environment["HOME"] ?? NSHomeDirectory()
/// Deletes what install.sh made, then this program. The .pkg puts it in /Library, which only an administrator can change: false.
func uninstall() -> Bool {
  guard Bundle.main.executablePath?.hasPrefix("\(home)/Library/Application Support/Spicetube/") == true else { return false }
  log("Uninstalling")
  let p = Process(); p.executableURL = URL(fileURLWithPath: "/bin/sh")
  // bootout comes last, because it also stops this script
  p.arguments = ["-c", "sleep 1; rm -rf \"$HOME/Library/LaunchAgents/app.spicetube.connect.plist\" \"$HOME/Library/Application Support/Spicetube\"; defaults delete app.spicetube.connect; launchctl bootout gui/$(id -u)/app.spicetube.connect || kill \(getpid())"]
  return (try? p.run()) != nil
}

/// For Safari, which can't ask by itself. This page only goes ahead when YouTube Music, which opened it, says so.
func uninstallPage() -> Response {
  Response(type: "text/html", headers: "X-Frame-Options: DENY\r\nCache-Control: no-store\r\n", body: """
  <!doctype html><title>Uninstall Spicetube</title><body style="font:16px system-ui;padding:24px;color-scheme:light dark"><p id="p">To uninstall Spicetube, use the button under Backup &amp; reset in its Marketplace.</p>
  <script>const music = "https://music.youtube.com";
  addEventListener("message", async (e) => {
    if (e.origin !== music || e.source !== opener || e.data !== "uninstall") return;
    p.textContent = "Removing Spicetube… If macOS asks about data from other apps, press Allow.";
    const r = await fetch("/uninstall", { method: "POST" }).catch(() => null);
    opener.postMessage(r?.ok ? "done" : "failed", music);
  });
  opener?.postMessage("ready", music);</script>
  """)
}
/// The script in the Userscripts app. macOS may ask first.
func removeScript() -> Bool {
  let file = home + "/Library/Containers/com.userscripts.macos.Userscripts-Extension/Data/Documents/scripts/Spicetube.user.js"
  do { try FileManager.default.removeItem(atPath: file); return true } catch { return (error as? CocoaError)?.code == .fileNoSuchFile }
}

// ---- A very small web server
struct Request { var method = "", path = "", headers: [String: String] = [:], body = "" }
struct Response { var status = "200 OK", type = "application/xml", headers = "", body = "" }

func address(_ ip: in_addr_t, _ port: UInt16) -> sockaddr_in {
  sockaddr_in(sin_len: UInt8(MemoryLayout<sockaddr_in>.size), sin_family: sa_family_t(AF_INET), sin_port: port.bigEndian, sin_addr: in_addr(s_addr: ip), sin_zero: (0, 0, 0, 0, 0, 0, 0, 0))
}
let addressSize = socklen_t(MemoryLayout<sockaddr_in>.size)
func with<T>(_ a: inout sockaddr_in, _ f: (UnsafeMutablePointer<sockaddr>) -> T) -> T { withUnsafeMutablePointer(to: &a) { $0.withMemoryRebound(to: sockaddr.self, capacity: 1, f) } }
func text(_ a: sockaddr_in) -> String { String(cString: inet_ntoa(a.sin_addr)) }
func set(_ fd: Int32, _ level: Int32, _ option: Int32, _ value: Int32 = 1) { var v = value; setsockopt(fd, level, option, &v, 4) }

func read(_ fd: Int32) -> Request? {
  var data = Data(), buffer = [UInt8](repeating: 0, count: 4096), head: Range<Data.Index>?, length = 0, r = Request()
  let end = Date().addingTimeInterval(10)
  while head == nil || data.count < head!.upperBound + length {
    let n = recv(fd, &buffer, buffer.count, 0)
    if n <= 0 || data.count > 16384 || Date() > end { return nil }
    data.append(contentsOf: buffer[0..<n])
    if data.first == 0x16 { return nil } // Safari trying https first
    if head == nil, let found = data.range(of: Data("\r\n\r\n".utf8)) {
      head = found
      let lines = String(decoding: data[..<found.lowerBound], as: UTF8.self).components(separatedBy: "\r\n"), first = lines[0].split(separator: " ")
      if first.count < 2 { return nil }
      r.method = String(first[0]); r.path = String(first[1].split(separator: "?")[0])
      for l in lines.dropFirst() { if let c = l.firstIndex(of: ":") { r.headers[l[..<c].lowercased()] = l[l.index(after: c)...].trimmingCharacters(in: .whitespaces) } }
      length = Int(r.headers["content-length"] ?? "0") ?? -1
      if length < 0 || length > 4096 { return nil }
    }
  }
  r.body = String(decoding: data[head!.upperBound...], as: UTF8.self)
  return r
}

func serve(_ port: UInt16, onlyThisMac: Bool, _ answer: @escaping (Request, String) -> Response) {
  let server = socket(AF_INET, SOCK_STREAM, 0)
  set(server, SOL_SOCKET, SO_REUSEADDR)
  var a = address(onlyThisMac ? inet_addr("127.0.0.1") : INADDR_ANY, port)
  if with(&a, { bind(server, $0, addressSize) }) != 0 || listen(server, 16) != 0 { die(errno == EADDRINUSE ? "Spicetube Connect is already running." : "Can't use port \(port): \(String(cString: strerror(errno)))") }
  let room = DispatchSemaphore(value: 24)
  Thread {
    while true {
      room.wait()
      let fd = accept(server, nil, nil)
      if fd < 0 { room.signal(); usleep(100_000); continue }
      Thread {
        defer { close(fd); room.signal() }
        var limit = timeval(tv_sec: 5, tv_usec: 0)
        setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &limit, socklen_t(MemoryLayout<timeval>.size)); setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &limit, socklen_t(MemoryLayout<timeval>.size))
        guard let r = read(fd) else { return }
        var here = sockaddr_in(), size = addressSize
        _ = with(&here) { getsockname(fd, $0, &size) }
        let out = answer(r, text(here))
        let bytes = Array("HTTP/1.1 \(out.status)\r\nContent-Type: \(out.type); charset=utf-8\r\nContent-Length: \(out.body.utf8.count)\r\nConnection: close\r\n\(out.headers)\r\n\(out.body)".utf8)
        var sent = 0
        while sent < bytes.count { let n = bytes[sent...].withUnsafeBytes { send(fd, $0.baseAddress, $0.count, 0) }; if n <= 0 { return }; sent += n }
      }.start()
    }
  }.start()
}

// Browsers always say which website a request comes from
func fromWebsite(_ r: Request) -> Bool { ["http", "file:", "null"].contains(where: (r.headers["origin"] ?? "").hasPrefix) }
// For Spicetube. Violentmonkey in Firefox sends no origin, so the userscript adds X-Spicetube, which a website can't send without asking first.
serve(pagePort, onlyThisMac: true) { r, _ in
  if r.method == "GET", r.path == "/safari", r.headers["host"] == "127.0.0.1:\(pagePort)" { return safariPage() }
  if r.method == "GET", r.path == "/uninstall", r.headers["host"] == "127.0.0.1:\(pagePort)" { return uninstallPage() }
  if r.method == "POST", r.path == "/uninstall", r.headers["origin"] == "http://127.0.0.1:\(pagePort)", r.headers["host"] == "127.0.0.1:\(pagePort)" {
    return removeScript() && uninstall() ? Response(type: "application/json", body: "{}") : Response(status: "409 Conflict") // its own page above
  }
  guard r.method == "POST", ["/poll", "/hello", "/uninstall"].contains(r.path), r.headers["origin"]?.hasPrefix("chrome-extension://") == true || (!fromWebsite(r) && r.headers["x-spicetube"] == "1"), r.headers["host"] == "127.0.0.1:\(pagePort)" else { return Response(status: "403 Forbidden") }
  if r.path == "/uninstall" { return uninstall() ? Response(type: "application/json", body: "{}") : Response(status: "409 Conflict") }
  return Response(type: "application/json", body: poll(hold: r.path == "/poll")) // hello: is it installed?
}
// For phones
serve(lanPort, onlyThisMac: false) { r, ip in
  if fromWebsite(r) { return Response(status: "403 Forbidden") }
  let base = "http://\(ip):\(lanPort)"
  switch (r.method, r.path) {
  case ("GET", "/device.xml"):
    return Response(headers: "Application-URL: \(base)/apps\r\n", body: """
    <?xml version="1.0"?>
    <root xmlns="urn:schemas-upnp-org:device-1-0"><specVersion><major>1</major><minor>0</minor></specVersion><URLBase>\(base)</URLBase><device><deviceType>urn:dial-multiscreen-org:device:dial:1</deviceType><friendlyName>\(xml(name))</friendlyName><manufacturer>Spicetube</manufacturer><modelName>Mac</modelName><UDN>uuid:\(id)</UDN><serviceList><service><serviceType>urn:dial-multiscreen-org:service:dial:1</serviceType><serviceId>urn:dial-multiscreen-org:serviceId:dial</serviceId><controlURL>/none</controlURL><eventSubURL>/none</eventSubURL><SCPDURL>/none</SCPDURL></service></serviceList></device></root>
    """)
  case ("GET", "/apps/YouTube"):
    return Response(body: "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<service xmlns=\"urn:dial-multiscreen-org:schemas:dial\" dialVer=\"1.7\"><name>YouTube</name><options allowStop=\"false\"/><state>running</state><link rel=\"run\" href=\"1\"/></service>")
  case ("POST", "/apps/YouTube"):
    var form: [String: String] = [:]
    for q in URLComponents(string: "?" + r.body)?.queryItems ?? [] { form[q.name] = q.value }
    // The YouTube Music app says it is the YouTube app with the topic "music". The YouTube app itself isn't supported.
    guard let code = form["pairingCode"], code.range(of: "^[A-Za-z0-9_-]{1,100}$", options: .regularExpression) != nil, form["theme"] == "m" || form["topic"] == "music" else { return Response(status: "503 Service Unavailable") }
    log("A phone wants to connect")
    received(code)
    return Response(headers: "Location: \(base)/apps/YouTube/1\r\n")
  default: return Response(status: "404 Not Found")
  }
}

// ---- Being found
let udp = socket(AF_INET, SOCK_DGRAM, 0)
set(udp, SOL_SOCKET, SO_REUSEADDR); set(udp, SOL_SOCKET, SO_REUSEPORT)
var any = address(INADDR_ANY, 1900)
if with(&any, { bind(udp, $0, addressSize) }) != 0 { die("Can't listen for phones: \(String(cString: strerror(errno)))") }

// Again and again, because the Mac can move to another network. Joining twice does nothing.
Thread {
  while true {
    var list: UnsafeMutablePointer<ifaddrs>?
    getifaddrs(&list)
    var i = list
    while let p = i?.pointee {
      if let a = p.ifa_addr, a.pointee.sa_family == sa_family_t(AF_INET), p.ifa_flags & UInt32(IFF_MULTICAST) != 0, p.ifa_flags & UInt32(IFF_UP) != 0, p.ifa_flags & UInt32(IFF_LOOPBACK) == 0 {
        var m = ip_mreq(imr_multiaddr: in_addr(s_addr: inet_addr(group)), imr_interface: a.withMemoryRebound(to: sockaddr_in.self, capacity: 1) { $0.pointee.sin_addr })
        setsockopt(udp, IPPROTO_IP, IP_ADD_MEMBERSHIP, &m, socklen_t(MemoryLayout<ip_mreq>.size))
      }
      i = p.ifa_next
    }
    freeifaddrs(list)
    // Without the Local Network permission nothing arrives, and macOS says nothing about it. Sending does fail.
    let ask = Array("M-SEARCH * HTTP/1.1\r\nHOST: \(group):1900\r\nMAN: \"ssdp:discover\"\r\nMX: 1\r\nST: spicetube:check\r\n\r\n".utf8)
    var to = address(inet_addr(group), 1900)
    let failed = with(&to) { sendto(udp, ask, ask.count, 0, $0, addressSize) } < 0 && (errno == EHOSTUNREACH || errno == EPERM)
    lock.lock()
    if failed != blocked { blocked = failed; lock.broadcast(); log(failed ? "macOS blocks this program from the local network, or there is no network." : "Phones can find this Mac.") }
    lock.unlock()
    sleep(15)
  }
}.start()

log("Ready as “\(name)”")
let types = ["urn:dial-multiscreen-org:service:dial:1", "urn:dial-multiscreen-org:device:dial:1", "upnp:rootdevice", "ssdp:all"]
var buffer = [UInt8](repeating: 0, count: 2048)
while true {
  var from = sockaddr_in(), size = addressSize
  let n = with(&from) { recvfrom(udp, &buffer, buffer.count, 0, $0, &size) }
  if n <= 0 { usleep(100_000); continue }
  let lines = String(decoding: buffer[0..<n], as: UTF8.self).components(separatedBy: "\r\n")
  guard lines[0].hasPrefix("M-SEARCH"), let st = lines.first(where: { $0.lowercased().hasPrefix("st:") })?.dropFirst(3).trimmingCharacters(in: .whitespaces), types.contains(st) else { continue }
  // Which of this Mac's addresses the phone can reach
  let probe = socket(AF_INET, SOCK_DGRAM, 0)
  var here = sockaddr_in(), hereSize = addressSize
  let ok = with(&from) { connect(probe, $0, addressSize) } == 0 && with(&here) { getsockname(probe, $0, &hereSize) } == 0
  close(probe)
  if !ok { continue }
  let out = Array("HTTP/1.1 200 OK\r\nCACHE-CONTROL: max-age=1800\r\nEXT:\r\nLOCATION: http://\(text(here)):\(lanPort)/device.xml\r\nSERVER: macOS UPnP/1.1 Spicetube/1\r\nST: \(st)\r\nUSN: uuid:\(id)::\(st)\r\nBOOTID.UPNP.ORG: 1\r\nCONFIGID.UPNP.ORG: 1\r\n\r\n".utf8)
  _ = with(&from) { sendto(udp, out, out.count, 0, $0, addressSize) }
}
