# Tray Order

Keeps the tray icons in GNOME's top bar (Discord, Steam, Syncthing…) in the
order you set, instead of whatever order the apps happened to start in.

Open the extension's settings and drag an app up or down, or use its ⋮ menu.
The top bar follows right away. The list reads left to right, as in the top bar.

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
git clone https://github.com/breno5g/tray-order
cd tray-order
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
checks that the top bar follows the set order, that an app keeps its place
after quitting and restarting, and saves screenshots of every state of the
settings window in `tests/shots/`.

## License

MIT
