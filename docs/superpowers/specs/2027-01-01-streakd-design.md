# Streakd design (approved 2027-01-01)

**Why:** a to-do app developers want to come back to: fast capture, real focus, visible momentum.

- Mac, Windows, Android from one codebase: Rust engine, Tauri 2 shell, TypeScript UI.
- Tasks: quick add (`fix login bug #api !high tomorrow`), command menu, global shortcut, particle burst on completion.
- Focus: full-screen timer tied to a task; code rain, starfield, aurora, synthwave scenes; rain and brown noise.
- Momentum: streaks with earned freezes (1 per 7 active days, max 3), contribution graph, XP/levels, daily boss task (2x XP), achievements, standup text.
- Mac widget: streak, graph, next tasks.
- Download page on Vercel; binaries on GitHub Releases.

**Non-goals (v1):** sync, accounts, paid code signing, telemetry.

**Approaches:** Tauri (picked: one UI on three platforms, small binaries); fully native Rust GUI (weak Android and animation story); Flutter/Electron (not Rust).

**Own calls:** JSON file with atomic writes, no database. A day counts toward the streak with one finished task or 10 focus minutes. The widget reads a snapshot file through a read-only sandbox exception, so no paid App Group is needed.
