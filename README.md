# Spicetube

Spicetify-style extensions, themes and snippets for YouTube Music on Chrome (including the installed app).

## Download

| | |
|---|---|
| **Spicetube** (the Chrome extension) | [Spicetube.zip](https://github.com/necromancer302323/spicetube/releases/latest/download/Spicetube.zip) |
| **Spicetube Connect** for Mac (optional, for Phone Sync) | [SpicetubeConnect.pkg](https://github.com/necromancer302323/spicetube/releases/latest/download/SpicetubeConnect.pkg) |
| **Spicetube Connect** for Windows (optional, for Phone Sync) | [SpicetubeConnect.exe](https://github.com/necromancer302323/spicetube/releases/latest/download/SpicetubeConnect.exe) |

Website: https://spicetube-website.vercel.app

## Install

You need Chrome 138 or newer.

### With the installer

Press Download on [the website](https://spicetube-website.vercel.app/#install) and open the file. It lists the browsers on your computer: tick one or more, and it goes through them with a small window for each step. It does the same as the commands below. It isn't signed, so the first time macOS wants you to press **Open Anyway** in System Settings > Privacy & Security. The Mac app is `install/app.applescript`, the Windows file `install/Install-Spicetube.cmd`.

### Mac, with one command

Open **Terminal**, paste this and press Return:

```sh
curl -fsSL https://spicetube-website.vercel.app/install.sh | bash
```

It downloads Spicetube, sets up the Phone Sync helper and opens the two places you need. Then you turn on **Developer mode** and drag the folder it shows onto the Extensions page. A browser only accepts an extension from outside its store from the person using it, so a script can't do those two on a Mac. YouTube Music then opens in your own browser, where you're already signed in.
It works with Chrome, Edge, Brave, Vivaldi and Opera. To choose, add for example ` -s edge` to the end (the website does that for you). Run the same command to update: it only swaps in the newest files, with nothing to click. ` -s update` does this for whichever browser you installed it in. Keep Developer mode on. To remove it, add ` -s uninstall`, then press **Remove** on the Extensions page.

### Firefox

On a Mac, `curl -fsSL https://spicetube-website.vercel.app/install.sh | bash -s firefox` sets up the Phone Sync helper and opens each place below in turn. On Windows, use `$env:SPICETUBE_BROWSER='firefox'; irm https://spicetube-website.vercel.app/install.ps1 | iex`. By hand:

1. Add [Violentmonkey](https://addons.mozilla.org/firefox/addon/violentmonkey/), a free add-on that runs scripts on websites.
2. Open [spicetube.user.js](https://spicetube-website.vercel.app/spicetube.user.js) and press **Install**.
3. Reload YouTube Music.

This is your own Firefox, so you stay signed in. The script holds the same code as the extension: `node install/userscript.mjs` builds `site/spicetube.user.js`, which is copied to the website. Raise the version in `manifest.json` for every change, or Violentmonkey won't update it. `install/firefox.test.mjs` tests it.

### Safari on a Mac

```sh
curl -fsSL https://spicetube-website.vercel.app/install.sh | bash -s safari
```

This sets up the Phone Sync helper, puts the script into the Userscripts app, and opens each place where you have to click. Safari only accepts extensions and permissions from the person using it. If macOS asks, let Terminal access data from other apps. To update, run it again, then click `</>` on YouTube Music once and reload the page. By hand:

1. Get [Userscripts](https://apps.apple.com/app/userscripts/id1463298887), a free app, from the App Store and open it once. Then tick it in Safari → Settings → Extensions.
2. Open [spicetube.user.js](https://spicetube-website.vercel.app/spicetube.user.js), click the `</>` icon next to the address bar, and click the message to install.
3. Open YouTube Music, click `</>` again, choose **Always Allow on This Website** and reload.

No flame button? In Settings → Extensions → Userscripts → **Edit Websites**, set `music.youtube.com` to **Allow**. It's the same script as for Firefox. For Phone Sync without a code, press **Phone Sync** → **Connect this Mac** once. For Spotify links, open `open.spotify.com`, click `</>` next to the address bar and choose **Always Allow on This Website** (CSV files work without this). KuGou lyrics aren't available in Safari.

### Windows, with one command

Open **PowerShell** from the Start menu, paste this and press Enter:

```powershell
irm https://spicetube-website.vercel.app/install.ps1 | iex
```

It does the same, and in Chrome it also turns on Developer mode and adds the folder for you while you watch. In Edge, or if that doesn't work on your computer, it shows the two steps. Run the same command to update. To remove it, use **Settings > Apps > Spicetube**, then **Remove** on the Extensions page. If Windows Firewall asks, allow private networks, which Phone Sync needs.
`.github/workflows/windows.yml` tests this in Chrome. Casting from a phone isn't covered.

### By hand

1. Download **Spicetube.zip** and unzip it (on Windows: right-click → **Extract All**). Move the **Spicetube** folder somewhere it can stay, because Chrome runs it from there.
2. Open `chrome://extensions` **in the Chrome profile you use for YouTube Music** and turn on **Developer mode**.
3. Click **Load unpacked** and choose the **Spicetube** folder. (From a copy of this repo, choose `extension`.)
4. Click **Details** on Spicetube and turn on **Allow User Scripts**. Chrome needs this to run extensions from the store.
5. Reload YouTube Music. The flame button appears in the bottom left corner. Click it to open the **Marketplace**.

To update, download the zip again, replace the files in the same folder, and click reload on Spicetube in `chrome://extensions`.

To control the music from your phone, see [Phone Sync](#phone-sync).

To uninstall, open the Marketplace → **Backup & reset** and press **Uninstall Spicetube…** at the very bottom. It also removes the phone helper and the folder the install command made. In Firefox it shows the last step, because a script can't delete itself there. You can also remove Spicetube from `chrome://extensions`. YouTube Music itself is never modified.

## How it maps to Spicetify

| Spicetify | Spicetube |
|---|---|
| Patches `xpui/index.html` on disk | Chrome MV3 extension; there are no app files to patch |
| `spicetifyWrapper` → `window.Spicetify` | `core.js` → `window.Spicetube` (also aliased as `Spicetify`) |
| `color.ini`, `user.css`, `--spice-*` | Same format and variables, mapped in `theme-map.css` |
| `config-xpui.ini` | `chrome.storage` via `sw.js` |
| `Extensions/`, `CustomApps/marketplace` | the online store (`store/`), `marketplace.js` |
| `spicetify apply` | `./spicetube apply`, then Cmd+R |

## Add your own

Marketplace → **Browse** downloads items from the online store and deletes them again, and **Installed** turns things on and off. For your own code, use Marketplace → Add your own (link, file or pasted code). From Terminal, which doesn't need Allow User Scripts:

```sh
./spicetube new my-extension      # starter file in extension/custom/
./spicetube add ~/some-file.js    # also .css snippets and color.ini themes
./spicetube list
./spicetube remove some-file.js
```

```js
// NAME: Example
// DESCRIPTION: Shown in the Marketplace
Spicetube.Player.addEventListener("songchange", (e) => Spicetube.showNotification(e.data.item.name));
new Spicetube.Playbar.Button("Skip 15s", "next", () => Spicetube.Player.skipForward());
```

API: `Player`, `Queue`, `addToQueue`, `removeFromQueue`, `Platform.History`, `LocalStorage`, `Keyboard`, `Mousetrap`,
`Topbar.Button`, `Playbar.Button`, `Playbar.Widget`, `Menu.Item`, `ContextMenu.Item`, `CustomApp`, `PopupModal`, `Settings`, `showNotification`.
Times are milliseconds and volume is 0 to 1, as in Spicetify.

A `.css` file with `/* TYPE: theme */` in its header is a full theme. Color schemes go in a comment, in `color.ini` format (see `store/themeSoft.css`).

`Settings.register(id, { title, fields, onChange })` gives an extension a settings window, opened by the gear in the Marketplace. `Settings.attach(button, id)` opens it by right-click. See `store/glass.js`.

## The store

`install/build.sh` builds `site/Spicetube-Mac.zip` and, with Go installed, `site/Spicetube-Windows.zip` for the one-command installers (the extension with all store items inside, and Spicetube Connect). Attach both to each release, and copy `install/install.sh`, `install/install.ps1`, `install/Install-Spicetube.cmd` and `site/Install-Spicetube.zip` to the website.

Spicetube's own items are in `store/`, not in the extension. `./spicetube publish` uploads them to the Google Cloud Storage bucket named in `store.json` (run `gcloud auth login` first).
Anyone can download from it; only the project's owner can change it. **Install** downloads one file into Chrome's storage and checks its SHA-256 against `catalog.json`, and **Remove** deletes it.
When a published file changes, people who have it see **Update** in the Marketplace. Item ids still start with `bundled/`, so older settings and backups keep working.

Only publish code you may share. Community themes belong to their authors and are always loaded from their own GitHub repositories.

## Themes, updates, backup

- The **Themes** page (flame button, or **Themes** in the Marketplace) shows every theme with a small preview: Spicetube's own, the YouTube Music themes in `extension/community.json` and GitHub repositories with the topic `spicetify-themes` (only their colors are used). The GitHub list is kept for a day.
- Items added from a link are checked for updates once a day. Nothing changes until you press **Update**.
- **Accounts**: each YouTube Music account keeps its own theme, turned-on extensions and extension settings, and they change by themselves when you switch. A new account starts with the look you have. What is installed, files added from Terminal, bookmarks, stats and playlist folders are shared.
- **Backup & reset** saves everything to one `.json` file. Ctrl+Shift+E resets Spicetube even if the page is broken.

## Playlists

- **Save to Several Playlists**: right-click a song, or use the ⋮ menu, and choose **Save to several playlists**.
- **Playlist Folders**: press **New folder** above your playlists in the sidebar. Drag playlists onto a folder, or use its pencil button. Folders exist only in Spicetube on this computer and are part of its backup. Your playlists themselves aren't changed.

## Spotify Import

Built in: open **Spotify Import** from the flame button in the bottom left corner. Paste a public playlist or album link (first 100 songs), or choose a CSV from
[exportify.net](https://exportify.net) for longer playlists, private ones and Liked Songs. No API keys are needed. Nothing is added until you press **Create playlist**.

Search and scoring are ported from [spotify_to_ytmusic](https://github.com/sigma67/spotify_to_ytmusic) (MIT License, Copyright (c) 2022 sigma67).
The Spotify link reader uses the public embed page, so a change by Spotify can break it. CSV import doesn't depend on that.

## Ad Blocker

Part of the extension and on by default. It removes ads from the song data before the player reads it (`extension/custom/adBlock.js`, registered by `early` in `sw.js` so that it runs before the page's own scripts). If one gets through, it is muted and fast-forwarded. Turn it off in Marketplace → Installed, then reload YouTube Music. YouTube changes how ads work from time to time, so it may need updates.

## Phone Sync

Control YouTube Music on any computer with Spicetube from the YouTube Music app on your iPhone or Android phone. Both show the same song, position, volume and queue. The music plays on the computer. It is part of the extension and on by default.

**Without a code, on the same Wi-Fi:** install Spicetube Connect once: `SpicetubeConnect.pkg` on a Mac, `SpicetubeConnect.exe` on Windows 10 or later (on the website, or build them with `connect/build.sh`). It starts by itself, now and at every login. On the phone: YouTube Music → **Cast** → the name of your computer.

**With a code**, on any computer and any network: press **Phone Sync** in the player bar → **Show TV code**. On the phone: YouTube Music → **Cast** → **Link with TV code** or **Add a device**. Not every version of the phone app has this. The link is renewed about every 5 days and then needs a new code.

- **Windows:** the program has not been tried on a real Windows computer yet. Opening it copies it to `%LOCALAPPDATA%\Spicetube Connect`; remove it in Settings → Apps. Allow it through the firewall when Windows asks. It isn't signed, so SmartScreen warns about it.
- **The Mac isn't under Cast?** Allow the local network on both. Mac: System Settings → Privacy & Security → Local Network → Spicetube Connect. iPhone: Settings → Apps → YouTube Music → Local Network.
- Anyone on the same Wi-Fi can cast to the Mac while Spicetube Connect runs. To turn it off, use System Settings → General → Login Items & Extensions. To remove it:
  `launchctl bootout gui/$(id -u)/app.spicetube.connect; sudo rm -r /Library/LaunchAgents/app.spicetube.connect.plist "/Library/Application Support/Spicetube"`
- Without an Apple developer signature, macOS blocks the downloaded installer until people choose **Open Anyway**. `connect/build.sh` signs it when `SIGN_APP` and `SIGN_PKG` are set; it still has to be notarized after that.
- YouTube Music has to stay open on the computer. The commands go through YouTube's cast service, so the phone can be on the same Wi-Fi or any other network.
- Spicetube Connect (`connect/main.swift` for Mac, `connect/windows/` for Windows) exists because Chrome extensions can't announce anything on the local network. It only does that, and passes on the pairing code the phone made up. Safari can't talk to it, so there the code goes through YouTube's cast service: both keep a secret word, which Safari gets once from `http://127.0.0.1:38521/safari`.
- Music that plays on the phone itself isn't synced, and the computer can't control it. Tap Cast to move it to the computer.
- With several YouTube Music windows open, only the first one is linked.
- `extension/custom/phoneSync.js` acts like a TV, and `connect` in `sw.js` passes its requests on. What was needed to do so comes from [yt-cast-receiver](https://github.com/patrickkfkan/yt-cast-receiver) (MIT License). This isn't an official YouTube API, so a change by YouTube can break it.

## Limits

- Vanilla-JS Spicetify extensions can work unmodified. Ones that need React, GraphQL, Cosmos or Spotify's page markup won't.
- YouTube Music blocks `el.innerHTML = "..."`. Use `Spicetube.h(...)`, or `Spicetube.html(str)` for markup you trust.
- Turning an extension off needs a page reload. After editing `core.js`, `bridge.js`, `marketplace.js`, `sw.js` or `manifest.json`, also click reload on Spicetube in `chrome://extensions`.
- It relies on YouTube Music internals, so a site update can break parts of it. Those lookups are all in `core.js`.
- Extensions run with full access to the YouTube Music page while you're signed in. Only add code you trust.
