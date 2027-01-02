# Streakd

A to-do and focus app for developers, on Mac, Windows and Android. The engine is Rust; the app is about 4 MB.

- **Quick add:** `fix login bug #api !high tomorrow`
- **Loops:** tasks that come back by themselves: `$daily`, `$weekdays`, `$repeat(monday,tuesday)`, `$repeat(10)` (every 10 days) or `$repeat(15th)`, typed or picked
- **Alerts:** add `$at(8pm)` to a task or a loop
- **Your desk:** levelling up unlocks things for it, like a rubber duck, a lamp or a little robot
- **Backup:** save everything to a file and restore it on any device
- **Focus mode:** a timer over a little pixel developer on the night shift, code rain, a starfield, aurora or synthwave, with rain or brown noise
- **Streaks:** with freezes you earn, a contribution graph, XP, a daily boss task and achievements
- **Standup:** yesterday, today and blockers, ready to paste
- **Welcome tour:** a one-minute, hands-on introduction the first time you open it
- **Mac widget:** your streak, graph and next tasks

Everything stays on your device. There is no account and no tracking. The app asks GitHub now and then whether there is a newer version.

## Install

Download it from [the website](https://streakd-wheat.vercel.app), or use one command, which also updates:

```sh
curl -fsSL https://streakd-wheat.vercel.app/install.sh | sh   # Mac, in Terminal
```

```powershell
irm https://streakd-wheat.vercel.app/install.ps1 | iex        # Windows, in PowerShell
```

If you downloaded it and your system blocks it, unblock just Streakd:

```sh
xattr -dr com.apple.quarantine /Applications/Streakd.app      # Mac
```

```powershell
Unblock-File "$HOME\Downloads\Streakd-windows-setup*.exe"     # Windows, before you run it
```

## Keys

| Key | Does |
| --- | --- |
| `Cmd/Ctrl+Shift+Space` | Open Streakd from any app |
| `Cmd/Ctrl+K` | Command menu |
| `n` | Add a task |
| `j` `k` | Move through the list |
| `x` `e` `b` `w` | Done, edit, make boss, mark blocked |
| `d` `l` | Set a date, new loop |
| `f` `s` | Focus, copy standup |

## Develop

You need Rust and Node 22 or newer.

```
npm install
npx tauri dev
```

To work on the interface in a browser, run `cargo run -p streakd-core --example dev_server` next to `npm run dev`.

| Folder | What it holds |
| --- | --- |
| `core` | All the rules, with tests |
| `src-tauri` | The app shell |
| `src` | The interface |
| `widget` | The Mac widget (SwiftUI) |
| `site` | The download page (`npm run site` refreshes its copy of the night scene) |

To release: change the version in `package.json`, `core`, `src-tauri` (two files) and `widget/Info.plist`, describe it in `CHANGELOG.md`, then push a tag such as `v1.2.0`. Installed apps offer the update by themselves. MIT licensed.
