-- "Install Spicetube", the app behind the Download button on Mac. It asks for the browser, then runs install.sh, which shows its steps in windows (SPICETUBE_GUI).
property browsers : {{"Chrome", "chrome", "Google Chrome"}, {"Safari", "safari", "Safari"}, {"Edge", "edge", "Microsoft Edge"}, {"Brave", "brave", "Brave Browser"}, {"Firefox", "firefox", "Firefox"}, {"Vivaldi", "vivaldi", "Vivaldi"}, {"Opera", "opera", "Opera"}}
on run
	set found to {}
	repeat with b in browsers
		if (do shell script "[ -d '/Applications/" & item 3 of b & ".app' ] || [ -d \"$HOME/Applications/" & item 3 of b & ".app\" ] && echo yes || echo no") is "yes" then set end of found to item 1 of b
	end repeat
	activate
	set picked to choose from list found with title "Install Spicetube" with prompt "Which browser do you use for YouTube Music?" default items {item 1 of found} OK button name "Install"
	if picked is false then return
	repeat with b in browsers
		if item 1 of b is item 1 of picked then set code to item 2 of b
	end repeat
	set progress total steps to -1
	set progress description to "Installing Spicetube…"
	set log_ to do shell script "mktemp"
	try
		do shell script "f=$(mktemp); { curl -fsSL --connect-timeout 15 --retry 2 \"${SPICETUBE_INSTALL:-https://spicetube-website.vercel.app/install.sh}\" -o $f && SPICETUBE_GUI=1 bash $f " & code & "; } >" & log_ & " 2>&1"
		activate
		display dialog "Spicetube is ready. Click the flame button in the bottom left of YouTube Music to open it." with title "Spicetube" buttons {"OK"} default button 1 with icon note
	on error number n
		if n is 3 then return -- pressed Stop
		activate
		display dialog "Spicetube couldn't be installed. Check your internet connection and open this app again." & return & return & (do shell script "tail -n 3 " & log_) with title "Spicetube" buttons {"OK"} default button 1 with icon caution
	end try
end run
