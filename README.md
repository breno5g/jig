<img src="docs/icon.svg" width="96" alt="">

# Jig

The tray icons in GNOME's top bar (Discord, Steam, Syncthing…) in the order and on the side you set, with the ones
you rarely use behind an arrow, like Bartender or Ice on a Mac.

The AppIndicator extension already shows tray icons, but it piles them all on the right in whatever order the apps
happened to start, so the order changes from one login to the next. Jig keeps the order you set.

## How it works

```
preferences ──GSettings: order and places──▶ extension ──moves each button──▶ top bar
```

- **Extension** (`extension/jig@breno5g/extension.js`): watches the top bar's left, center and right boxes. When an
  item shows up or leaves, it sorts them all before the next frame: each one on its side, in the set order, and
  the hidden ones in a box behind the arrow. Tray icons are told apart by their StatusNotifierItem Id, or by window
  class for old X11 icons, so they keep their place across restarts. Other extensions' indicators (Focus Timer,
  Pamac updates, Removable Drives…) are told apart by their role. GNOME's own items (Activities, the clock, the
  system menu) stay where they are. Turning the extension off puts every icon back where it came from.
- **Arrow**: click it, or press Enter or Space, to show the hidden icons next to it. It folds on the next click,
  when a hidden icon's menu closes, or after a click that opens no menu (a double click that opens the app).
- **Preferences** (`prefs.js`): one section per place (Left, Center, Right, Hidden), each read left to right as in
  the top bar. Drag an app within or between sections, or use its ⋮ menu (Move Up, Move Down, Move to…, Forget).
  The top bar follows right away.
- **Settings** (`schemas/`): `apps` holds every app seen so far, in order, so an app gets its place back when it
  starts again. `places` maps each app to its side; an app gets the side it first showed up on, so nothing moves
  until you move it. `running` is written by the extension, so the preferences (a process of their own) know which
  apps are in the top bar now.

The ordering logic is pure and lives in `extension/jig@breno5g/order.js`.

## Status

Checked in a headless GNOME Shell with fake tray apps (`tests/shots.sh`): the order and sides, an app's place
after it quits and starts again, the arrow by click and keyboard, a hidden app never flashing in the bar while it
starts, and every icon going back when the extension is turned off. Drag and drop and the ⋮ menu aren't covered
there yet.

Known gaps:

- Jig reads two private fields of AppIndicator's buttons (`_indicator` and `_icon`). An AppIndicator update can
  break it.
- Tray Icons: Reloaded groups old X11 icons in a single button of its own, which Jig can't reorder.
- An indicator that hides itself (Pamac with no updates, Removable Drives with no drive) is listed without "Not
  running", though nothing shows in the top bar.
- Not on extensions.gnome.org yet.

## Try it

1. GNOME Shell 48 or 51, with the [AppIndicator and KStatusNotifierItem Support](https://extensions.gnome.org/extension/615/)
   extension (Debian and Ubuntu package it as Ubuntu AppIndicators) turned on for app tray icons. Other extensions'
   indicators work without it.
2. Install and log out and back in (GNOME on Wayland only loads extension code at login):
   ```sh
   git clone https://github.com/breno5g/jig && cd jig && ./install.sh
   ```
   It links the extension from the repo into `~/.local/share/gnome-shell/extensions/`, so a `git pull` and a new
   login update it.
3. Open Extensions › Jig › Settings (or `gnome-extensions prefs jig@breno5g`) and drag an app up, down or into
   another section. The top bar follows right away.
4. Quit an app and start it again: it gets its place back. New apps go to the end. Forget, in the ⋮ menu of an
   app that isn't running, removes it from the list.

## Tests

```sh
gjs -m tests/order.test.js   # ordering logic
tests/shots.sh               # headless GNOME Shell: checks + screenshots of the top bar and settings in tests/shots/
```

`tests/shots.sh` runs the Shell on its own D-Bus session, with its own config and runtime dirs, so it never
touches the running session.
