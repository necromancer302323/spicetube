#!/bin/sh
# Builds Spicetube Connect: site/SpicetubeConnect.pkg for Mac, and site/SpicetubeConnect.exe for Windows if Go (https://go.dev) is installed
# SIGN_APP="Developer ID Application: ..." and SIGN_PKG="Developer ID Installer: ..." sign it. Without them, macOS warns people who download it.
set -e
cd "$(dirname "$0")"
VERSION=1.2
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
APP="$T/root/Library/Application Support/Spicetube/Spicetube Connect.app"
mkdir -p "$APP/Contents/MacOS" "$T/root/Library/LaunchAgents" "$T/scripts"
for a in arm64 x86_64; do swiftc -O -swift-version 5 -target $a-apple-macosx12.0 main.swift -o "$T/$a"; done
lipo -create "$T/arm64" "$T/x86_64" -output "$APP/Contents/MacOS/SpicetubeConnect"
cat > "$APP/Contents/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>app.spicetube.connect</string><key>CFBundleName</key><string>Spicetube Connect</string><key>CFBundleExecutable</key><string>SpicetubeConnect</string>
<key>CFBundlePackageType</key><string>APPL</string><key>CFBundleShortVersionString</key><string>$VERSION</string><key>CFBundleVersion</key><string>$VERSION</string>
<key>LSMinimumSystemVersion</key><string>12.0</string><key>LSUIElement</key><true/>
<key>NSLocalNetworkUsageDescription</key><string>Lets YouTube Music on your phone find this Mac under Cast.</string>
</dict></plist>
P
cat > "$T/root/Library/LaunchAgents/app.spicetube.connect.plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>Label</key><string>app.spicetube.connect</string><key>AssociatedBundleIdentifiers</key><string>app.spicetube.connect</string>
<key>ProgramArguments</key><array><string>/Library/Application Support/Spicetube/Spicetube Connect.app/Contents/MacOS/SpicetubeConnect</string></array>
<key>RunAtLoad</key><true/><key>KeepAlive</key><true/><key>ThrottleInterval</key><integer>30</integer><key>ProcessType</key><string>Background</string>
</dict></plist>
P
# Starts it right after installing, without a new login
cat > "$T/scripts/postinstall" <<'P'
#!/bin/sh
U=$(stat -f %u /dev/console)
[ "$U" -gt 0 ] || exit 0
launchctl bootout "gui/$U/app.spicetube.connect" 2>/dev/null && sleep 2
launchctl bootstrap "gui/$U" /Library/LaunchAgents/app.spicetube.connect.plist || true
P
chmod +x "$T/scripts/postinstall"
plutil -lint -s "$APP/Contents/Info.plist" "$T/root/Library/LaunchAgents/app.spicetube.connect.plist"
codesign --force --options runtime --sign "${SIGN_APP:--}" "$APP"
pkgbuild --analyze --root "$T/root" "$T/parts.plist" >/dev/null
plutil -replace 0.BundleIsRelocatable -bool false "$T/parts.plist" # or the installer updates any other copy it finds
pkgbuild --root "$T/root" --component-plist "$T/parts.plist" --scripts "$T/scripts" --identifier app.spicetube.connect --version $VERSION --ownership recommended "$T/part.pkg" >/dev/null
productbuild --package "$T/part.pkg" ${SIGN_PKG:+--sign "$SIGN_PKG"} ../site/SpicetubeConnect.pkg >/dev/null
echo "Built site/SpicetubeConnect.pkg"
if command -v go >/dev/null; then
  (cd windows && CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -trimpath -ldflags "-s -w -H=windowsgui" -o ../../site/SpicetubeConnect.exe .)
  echo "Built site/SpicetubeConnect.exe"
else echo "Go isn't installed, so the Windows program wasn't built."; fi
