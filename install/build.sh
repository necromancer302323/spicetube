#!/bin/sh
# Builds site/Spicetube-Mac.zip, which install.sh downloads: Spicetube.app, the extension with all store items inside, and Spicetube Connect
# Also site/Spicetube-Windows.zip for install.ps1, if Go is installed
set -e
cd "$(dirname "$0")/.."
sh connect/build.sh
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
VERSION=$(plutil -extract version raw extension/manifest.json)
mkdir -p "$T/out" "$T/out/Spicetube.app/Contents/MacOS" "$T/out/Spicetube.app/Contents/Resources"
cp -R extension "$T/out/extension"; find "$T/out/extension" -name '.*' -type f -delete
# In extension/bundled/ they are ordinary extension files, which need no Allow User Scripts
cp -R store "$T/out/extension/bundled"; find "$T/out/extension/bundled" -name '.*' -type f -delete
python3 - "$T/out/extension" <<'P'
import json, os, sys
root = sys.argv[1]; index = json.load(open(root + "/index.json"))
json.dump(index + sorted("bundled/" + f for f in os.listdir(root + "/bundled")), open(root + "/index.json", "w"), indent=1)
P
pkgutil --expand-full site/SpicetubeConnect.pkg "$T/pkg"
cp -R "$T/pkg/part.pkg/Payload/Library/Application Support/Spicetube/Spicetube Connect.app" "$T/out/"
APP="$T/out/Spicetube.app/Contents"
cp install/launcher.sh "$APP/MacOS/Spicetube"; chmod +x "$APP/MacOS/Spicetube"
sips -s format icns install/icon.png --out "$APP/Resources/icon.icns" >/dev/null
cat > "$APP/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>app.spicetube</string><key>CFBundleName</key><string>Spicetube</string><key>CFBundleExecutable</key><string>Spicetube</string>
<key>CFBundleIconFile</key><string>icon</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleShortVersionString</key><string>$VERSION</string><key>CFBundleVersion</key><string>$VERSION</string>
<key>LSMinimumSystemVersion</key><string>12.0</string><key>LSUIElement</key><true/><key>LSArchitecturePriority</key><array><string>arm64</string><string>x86_64</string></array>
</dict></plist>
P
plutil -lint -s "$APP/Info.plist"
codesign --force --sign "${SIGN_APP:--}" "$T/out/Spicetube.app"
rm -f site/Spicetube-Mac.zip; ditto -c -k --norsrc "$T/out" site/Spicetube-Mac.zip
echo "Built site/Spicetube-Mac.zip ($VERSION)"
if command -v go >/dev/null; then
  mkdir "$T/win"; cp -R "$T/out/extension" site/SpicetubeConnect.exe install/icon.ico "$T/win/"
  rm -f site/Spicetube-Windows.zip; (cd "$T/win" && zip -qr -X "$OLDPWD/site/Spicetube-Windows.zip" .)
  echo "Built site/Spicetube-Windows.zip ($VERSION)"
fi
