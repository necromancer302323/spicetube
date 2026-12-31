-- "Install Spicetube", the app behind the Download button on Mac. It only fetches install.sh and runs it with windows, so it's small and never outdated.
on run
	try
		do shell script "f=$(mktemp) && curl -fsSL --connect-timeout 15 --retry 2 \"${SPICETUBE_INSTALL:-https://spicetube-website.vercel.app/install.sh}\" -o $f && bash $f gui >/dev/null 2>&1"
	on error
		activate
		display dialog "Spicetube couldn't be reached. Check your internet connection and open this app again." with title "Install Spicetube" buttons {"OK"} default button 1 with icon caution
	end try
end run
