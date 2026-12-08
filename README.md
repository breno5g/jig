<img src="docs/icon.svg" width="96" alt="">

# Jig

Keeps the tray icons in GNOME's top bar (Discord, Steam, Syncthing…) in the
order and on the side you set, and hides the ones you rarely use behind an
arrow, instead of piling them up on the right in whatever order the apps
happened to start in.

Open the extension's settings and drag an app up or down, or use its ⋮ menu.
The top bar follows right away. Each section reads left to right, as in the
top bar:

- **Left**, next to Activities; **Center**, next to the clock; **Right**, next
  to the system menu.
- **Hidden**, behind an arrow (‹) in the top bar. Click it to show the hidden
  icons next to it; it folds again when you click it or when you close a
  hidden icon's menu.

Drag an app into another section, or use ⋮ › Move to…. Every app starts on the
side it first showed up on, so nothing moves until you move it.

- Works with any app whose tray icon the AppIndicator extension shows, new
  (StatusNotifierItem) or old (X11), and with other extensions' top-bar
  indicators (Focus Timer, Pamac updates, Removable Drives…).
- Apps are remembered after they quit, so an app gets its place back when it
  starts again. New apps go to the end. **Forget** removes an app that isn't
  running.
- GNOME's own items (Activities, the clock, the system menu) stay where they
  are.

## Requirements

- GNOME Shell 51
- For app tray icons: the [AppIndicator and KStatusNotifierItem Support](https://extensions.gnome.org/extension/615/)
  extension, turned on. Tray Icons: Reloaded groups old X11 icons in a single
  button of its own, which this extension can't reorder.

## Install

```sh
git clone https://github.com/breno5g/jig
cd jig
./install.sh
```

It links the extension into `~/.local/share/gnome-shell/extensions/`. Log out
and back in afterwards: GNOME on Wayland only loads extension code at login.

## Tests

```sh
gjs -m tests/order.test.js   # ordering logic
tests/shots.sh               # headless GNOME Shell with fake tray apps
```

`tests/shots.sh` starts a headless GNOME Shell on its own D-Bus session, with
its own config and runtime dirs, so it never touches the running session. It
checks that the top bar follows the set order and sides, that an app keeps its
place after quitting and restarting, that the arrow works by click and keyboard,
that a hidden app never flashes in the bar while starting, and that turning the
extension off puts every icon back. It saves screenshots of the top bar and of
every state of the settings window in `tests/shots/`.

## License

MIT
