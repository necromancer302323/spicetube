#!/bin/bash
# Spicetube.app: opens YouTube Music in a Chrome window of its own, with Spicetube loaded. The usual Chrome and its extensions are never touched.
# Chrome forgets an extension loaded this way when it quits, so this runs at every start. Settings and the Google sign-in stay in Profile.
H="${SPICETUBE_DIR:-$HOME/Library/Application Support/Spicetube}"; P="$H/Profile"
say() { osascript -e 'on run a' -e 'display dialog (item 1 of a) with title "Spicetube" buttons {"OK"} default button 1' -e 'end run' "$1" >/dev/null 2>&1; }
for CH in "/Applications/Google Chrome.app" "$HOME/Applications/Google Chrome.app"; do [ -d "$CH" ] && break; done
V=$(defaults read "$CH/Contents/Info" CFBundleShortVersionString 2>/dev/null)
[ "${V%%.*}" -ge 138 ] 2>/dev/null || { say "Spicetube needs Google Chrome 138 or newer. Install or update Chrome, then open Spicetube again."; open https://www.google.com/chrome/; exit 1; }
CH="$CH/Contents/MacOS/Google Chrome"
chrome() { exec "$CH" --user-data-dir="$P" --no-first-run --no-default-browser-check "$@" >/dev/null 2>&1; }
MUSIC=https://music.youtube.com/
mkdir -p "$P"

SIGNIN="https://accounts.google.com/ServiceLogin?service=youtube&continue=$MUSIC"
# Already open: another window is enough
L=$(readlink "$P/SingletonLock"); if [ -n "$L" ] && kill -0 "${L##*-}" 2>/dev/null; then
  case "$(ps -o command= -p "${L##*-}")" in *ServiceLogin*) MUSIC=$SIGNIN ;; esac # still signing in
  (chrome --app="$MUSIC"); exit
fi

# Google doesn't allow signing in while an extension is loaded this way, so that happens first, in plain Chrome. This only checks that the cookie exists.
signed_in() { [ "$(sqlite3 -readonly "$P/Default/Cookies" "select count(*) from cookies where host_key='.youtube.com' and name='SID'" 2>/dev/null)" -gt 0 ] 2>/dev/null; }
# The last step of a sign-in is this page, which signs in YouTube. Chrome writes its history every 10 seconds, but cookies only every 30.
finished() { sqlite3 "file:$P/Default/History?immutable=1" "select count(*) from urls where url like 'https://accounts.youtube.com/accounts/SetSID%' and last_visit_time/1000000-11644473600 >= $START" 2>/dev/null | grep -q '[1-9]'; }
if [ -z "$SPICETUBE_NO_SIGNIN" ] && ! signed_in; then
  START=$(date +%s)
  (chrome --app="$SIGNIN") & C=$!
  # Goes on by itself after signing in. Quitting that window (Cmd+Q) starts Spicetube without signing in.
  while kill -0 $C 2>/dev/null && ! finished; do sleep 1; done
  sleep 2; kill $C 2>/dev/null; wait $C 2>/dev/null # Chrome saves the cookies when it quits
fi

# Chrome takes commands on 3 and answers on 4. Only this script and Chrome can reach them. Chrome keeps both open, so this script can end.
D=$(mktemp -d); mkfifo "$D/in" "$D/out"; exec 3<>"$D/in" 4<>"$D/out"; rm -r "$D"
(chrome --no-startup-window --remote-debugging-pipe --enable-unsafe-extension-debugging) & C=$!
printf '{"id":1,"method":"Extensions.loadUnpacked","params":{"path":"%s"}}\0' "$H/extension" >&3
IFS= read -r -d '' -t 30 R <&4
case "$R" in *'"result"'*) (exec 3>&- 4>&-; chrome --app=$MUSIC) ;; *) kill $C 2>/dev/null; say "Spicetube couldn't start. Install it again from the website. (${R:-Chrome gave no answer})"; exit 1 ;; esac
