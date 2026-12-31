#!/bin/sh
# Builds site/Spicetube-Mac.zip, which install.sh downloads: the extension with all store items inside, and Spicetube Connect
# Also site/Spicetube-Windows.zip for install.ps1, if Go is installed
set -e
cd "$(dirname "$0")/.."
sh connect/build.sh
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
VERSION=$(plutil -extract version raw extension/manifest.json)
mkdir -p "$T/out"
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
rm -f site/Spicetube-Mac.zip; ditto -c -k --norsrc "$T/out" site/Spicetube-Mac.zip
echo "Built site/Spicetube-Mac.zip ($VERSION)"
# The Download button for Mac: site/Install-Spicetube.zip
A="$T/Install Spicetube.app"; osacompile -o "$A" install/app.applescript
for K in "CFBundleIdentifier app.spicetube.install" "CFBundleShortVersionString $VERSION" "NSAppleEventsUsageDescription This opens your browser's Extensions page."; do plutil -replace "${K%% *}" -string "${K#* }" "$A/Contents/Info.plist"; done
for K in $(plutil -convert xml1 -o - "$A/Contents/Info.plist" | grep -o 'NS[A-Za-z]*UsageDescription' | grep -v AppleEvents); do plutil -remove "$K" "$A/Contents/Info.plist"; done # camera, contacts and so on, which it never uses
cp install/icon.icns "$A/Contents/Resources/applet.icns"; rm -f "$A/Contents/Resources/Assets.car"; plutil -remove CFBundleIconName "$A/Contents/Info.plist" 2>/dev/null || true
xattr -cr "$A"; codesign --force --deep --sign "${SIGN_APP:--}" "$A" 2>/dev/null; codesign --verify --deep --strict "$A"
rm -f site/Install-Spicetube.zip; ditto -c -k --norsrc --keepParent "$A" site/Install-Spicetube.zip
echo "Built site/Install-Spicetube.zip"
if command -v go >/dev/null; then
  mkdir "$T/win"; cp -R "$T/out/extension" site/SpicetubeConnect.exe "$T/win/"
  rm -f site/Spicetube-Windows.zip; (cd "$T/win" && zip -qr -X "$OLDPWD/site/Spicetube-Windows.zip" .)
  echo "Built site/Spicetube-Windows.zip ($VERSION)"
fi
