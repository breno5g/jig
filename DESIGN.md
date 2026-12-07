# DESIGN.md · Tray Order

> If this file and the code disagree, the code wins until the person decides. Note the conflict under Open questions.

## Product

A GNOME Shell extension that keeps the tray icons in the top bar (Discord,
Steam, SyncThingy, Solaar…) in the order the author sets. It exists because
the icons land in whatever order the apps happened to start. Main job: open
the extension's settings, drag an app up or down, and see the top bar follow.

Version 1:

- One preferences page: the tray apps, left to right in the top bar, reordered
  by dragging or with Move up / Move down.
- Apps are remembered after they close, so an app keeps its place the next
  time it starts. New apps go to the end. Forget removes an app from the list.
- App tray icons (through the AppIndicator extension, one per app) and other
  extensions' top-bar indicators (Focus Timer, Pamac, Removable Drives).
  GNOME's own items (Activities, clock, system menu) stay where they are.

## Audience and voice

- The author first, on their desktop (GNOME 51, Wayland). Public repository
  (assumed, like TabScreen and Corneta).
- Interface text in English, sentence case (carried over from TabScreen and
  Corneta).

## Mood

Words: native (carried over). It should look like a page of GNOME Settings.
Never like: anything that gives away it's an extension (carried over).

## Brand

None of its own. Design system source: libadwaita's stock widgets in the
preferences window (`Adw.PreferencesPage`, `Adw.PreferencesGroup`,
`Adw.ActionRow`, `Adw.StatusPage`). App icons and names come from the app's
desktop file when GNOME can find it. No stylesheet: light and dark follow the
system.

## References

- **GNOME Settings › Search › app list**: take the drag handle on each row,
  the ⋮ menu with Move up / Move down for the keyboard, and the app icon and
  name per row. Avoid: the on/off switch per app; hiding icons isn't part of
  version 1.
- **Corneta, TabScreen** (the author's extensions): take the native look and
  English text. Avoid: nothing noted.

## Constraints

- GNOME Shell 51 on Wayland: extension code only reloads at login.
- Tray icons come from the AppIndicator extension
  (`appindicatorsupport@rgcjonas.gmail.com`). Its icons are identified by the
  item's Id (`discord_status_icon_1`, `SyncThingy`, `steam`) or, for old X11
  tray icons, by window class. Names like "Discord" come from GNOME and can be
  missing while the app has no window open.
- Tray Icons: Reloaded groups old X11 tray icons in a single button of its
  own, which this extension can't reorder (turned off here, see below).
- The preferences window runs in its own process: it learns which apps are in
  the top bar right now through the extension's settings.

## Decisions log

- 2026-12-07 — The order is set in a preferences window (Extensions ›
  Settings), not by dragging icons in the top bar. Picked by the author: it
  works for apps that are closed and needs much less code.
- 2026-12-07 — No design tool: libadwaita's widgets are the design system, so
  there's nothing to import or draw outside the real window. Boards are
  screenshots of the real preferences window.
- 2026-12-07 — Approved states: default, empty, one app, first/last row,
  many apps, long name, app without a desktop file, changes while open,
  Forget, AppIndicator off.
- 2026-12-07 — Name "Tray Order", UUID `tray-order@breno5g`; Tray Icons:
  Reloaded turned off — the author approved both. It was marked for GNOME 50
  only, and AppIndicator already shows X11 icons one per app.
- 2026-12-07 — Works with any tray app AppIndicator shows; nothing is tied to
  Discord or Steam (the author's request).
- 2026-12-07 — Apps are told apart by their StatusNotifierItem Id (Electron's
  `discord_status_icon_1`, `SyncThingy`) or X11 window class: stable across
  restarts, unlike the bus name AppIndicator keys its icons by.
- 2026-12-07 — Names and icons come from a desktop-file search on the item's
  title, or its Id without `_status_icon_<n>`: Discord sends no title and has
  no window while minimised to the tray.
- 2026-12-07 — Group title "Tray Icons" and menu items "Move Up", "Move Down",
  "Forget" in Title Case, as GNOME's HIG and Settings › Search do; the
  description stays in sentence case.
- 2026-12-07 — Forget only shows for apps that aren't running: a running app
  would come straight back at the end. A toast offers Undo.
- 2026-12-07 — The drag handle is leftmost, then the app icon — found in the
  self-check, as in Settings › Search.
- 2026-12-07 — Public on GitHub under MIT (github.com/breno5g/tray-order),
  like Corneta — the author's request.
- 2026-12-07 — Apps without a desktop file get the full-colour
  `application-x-executable` icon — found in the self-check: the symbolic one
  looked like a white block among colour icons.

- 2026-12-07 — Other extensions' indicators are ordered too, alongside app
  icons — the author's report: Focus Timer showed in the top bar but not in
  the list. GNOME's own items come from `Main.sessionMode.panel` and stay put.
  Extensions are named by their metadata when the role is their UUID, else
  their button's accessible name, else the role split into words
  ("Pamac Update Indicator"); their icon is the puzzle piece GNOME uses for
  extensions.
- 2026-12-07 — Apps are matched by `StartupWMClass` too: Telegram's tray
  title is its window class, "TelegramDesktop".

## Open questions

- Drag and drop and the ⋮ menu aren't covered by the headless screenshots;
  try them once after logging in.
- A hidden indicator (Pamac with no updates, Removable Drives with no drive)
  is listed without "Not running", though nothing shows in the top bar.
- Publish on extensions.gnome.org?
