# DESIGN.md · Jig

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

Version 2 (the top bar was crowded, all on the right):

- Each app goes Left (after Activities), Center (after the clock), Right
  (before the system menu) or Hidden. The preferences page has one section
  per place; drag within or between them, or ⋮ › Move to….
- Hidden apps sit behind an arrow at the start of the right side. Clicking it
  (or Enter/Space) shows them inline, left of the arrow; it folds on the next
  click or when a hidden icon's menu closes. No arrow when nothing hidden is
  showing.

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
  name per row. Avoid: the on/off switch per app; hiding is a place (the
  Hidden section), not a switch.
- **Bartender / Ice (macOS menu bar)**: take hidden icons revealed inline
  next to an arrow, in the bar itself. Avoid: a separate pop-up of icons
  (Windows' ^): app menus would open from inside another menu.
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

- 2026-12-07 — Version 2: both a side per app (Left, Center, Right) and
  Hidden behind an arrow — the author picked "Both". Center stays though the
  clock is then no longer centred (GNOME centres the whole center box): the
  author's call.
- 2026-12-07 — Hidden icons show inline next to the arrow, not in a pop-up:
  their menus keep opening from the top bar as usual.
- 2026-12-07 — The drawer folds on the arrow (click, Enter, Space) or when a
  hidden icon's menu closes, never on a timer; going from one hidden menu to
  the next keeps it open. Hidden apps asking for attention get no badge on
  the arrow: Telegram changes its own icon instead of the SNI status. Both
  the author's approval of the suggestions.
- 2026-12-07 — Arrow: `pan-start-symbolic` folded, `pan-end-symbolic` open
  with the stock `:checked` panel-button look, a toggle button for screen
  readers ("Show/Hide Hidden Icons") — built like GNOME's Activities button.
- 2026-12-07 — Preferences: four sections instead of a side dropdown per row,
  since the order only means something within a side. An empty section shows
  "Drag an app here" and takes drops. A row dropped from another section lands
  just above the row it's dropped on.
- 2026-12-07 — An app gets the side it first shows up on (stored in
  `places`), so nothing moves after the upgrade. Forget also forgets the
  side; Undo restores it.
- 2026-12-07 — AppIndicator shows an icon ~50 ms before it knows the app
  (found by the headless frame check): such icons wait in the folded drawer,
  so a hidden app never flashes in the bar at login.
- 2026-12-08 — Renamed Tray Order → Jig, as part of the Graticule app family
  (see ~/Development/projects/design-system/DESIGN.md). UUID `jig@breno5g`,
  schema `org.gnome.shell.extensions.jig`.
- 2026-12-08 — A click on a hidden icon that opens no menu (a double click
  that opens the app, an icon without a menu) folds the drawer too, checked a
  double-click time after the release, since AppIndicator holds a single
  click's menu back that long.

## Open questions

- Drag and drop and the ⋮ menu (now with Move to…) aren't covered by the
  headless screenshots; try them once after logging in.
- A hidden indicator (Pamac with no updates, Removable Drives with no drive)
  is listed without "Not running", though nothing shows in the top bar.
- Publish on extensions.gnome.org?
