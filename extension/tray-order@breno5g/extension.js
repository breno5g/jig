import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import {arrange, remember, roleName} from './order.js';

/** The AppIndicator extension adds every tray icon to the panel under this prefix. */
const TRAY_PREFIX = 'appindicator-';

/** Which app owns an AppIndicator button: SNI items by their Id, old X11 tray icons by window class. */
function trayApp(button) {
    // shortcut: reads AppIndicator's private _indicator and _icon; recheck them when AppIndicator changes.
    const sni = button._indicator;
    const id = sni ? sni.id : button._icon?.wm_class;
    if (!id)
        return null;

    // Chromium and Electron apps (Discord) name their item "<app>_status_icon_<n>" and leave the title empty.
    const label = sni?.title || id.replace(/_status_icon_\d+$/, '');
    const appSystem = Shell.AppSystem.get_default();
    // Labels are often the window class ("TelegramDesktop"); otherwise search for the app.
    // shortcut: the app's name and icon are guessed from its label; ask Shell.WindowTracker by PID if guesses go wrong.
    const hit = Shell.AppSystem.search(label)[0]?.[0];
    const app = appSystem.lookup_startup_wmclass(label) || appSystem.lookup_desktop_wmclass(label) ||
        (hit && appSystem.lookup_app(hit));
    return {id, name: app?.get_name() || label, icon: app?.get_icon()?.to_string() ?? ''};
}

/** What a top-bar item is: AppIndicator icons by app, other extensions' indicators by their role. */
function panelItem(role, button) {
    if (role.startsWith(TRAY_PREFIX))
        return trayApp(button);
    // Many extensions use their UUID as the role (Focus Timer); others name their button.
    const name = Main.extensionManager.lookup(role)?.metadata.name || button.accessible_name || roleName(role);
    return {id: role, name, icon: 'application-x-addon'};
}

export default class TrayOrderExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._boxes = [Main.panel._leftBox, Main.panel._centerBox, Main.panel._rightBox];
        this._stopped = false;
        this._signals = this._boxes.flatMap(box => [
            [box, box.connect('child-added', () => this._queue())],
            [box, box.connect('child-removed', () => this._queue())],
            // Shutting down destroys the panel without disabling extensions.
            [box, box.connect('destroy', () => this._stop())],
        ]);
        this._signals.push([this._settings, this._settings.connect('changed::apps', () => this._queue())]);
        this._queue();
    }

    disable() {
        this._stop();
        for (const [object, id] of this._signals)
            object.disconnect(id);
        // Nothing is ordered while disabled, so the preferences show every app as not running.
        this._settings.set_strv('running', []);
        this._settings = this._boxes = this._signals = null;
    }

    _stop() {
        this._stopped = true;
        if (this._idle)
            GLib.source_remove(this._idle);
        this._idle = null;
    }

    /** Icons arrive one by one at login; sort once they settle. */
    _queue() {
        if (this._stopped)
            return;
        this._idle ??= GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._idle = null;
            this._sync();
            return GLib.SOURCE_REMOVE;
        });
    }

    _sync() {
        // GNOME's own items (Activities, clock, system menu…) keep their places.
        const core = new Set(Object.values(Main.sessionMode.panel).flat());
        const seen = new Map();
        for (const [role, button] of Object.entries(Main.panel.statusArea)) {
            const item = button && !core.has(role) ? panelItem(role, button) : null;
            if (item)
                seen.set(button.container, item);
        }

        const known = this._settings.get_value('apps').deepUnpack();
        const apps = remember(known, seen.values());
        if (JSON.stringify(apps) !== JSON.stringify(known))
            this._settings.set_value('apps', new GLib.Variant('a(sss)', apps));

        const running = [...new Set([...seen.values()].map(app => app.id))];
        if (running.join('\n') !== this._settings.get_strv('running').join('\n'))
            this._settings.set_strv('running', running);

        const order = apps.map(([id]) => id);
        for (const box of this._boxes) {
            arrange(box.get_children(), child => seen.get(child)?.id ?? null, order).forEach((child, i) => {
                if (box.get_child_at_index(i) !== child)
                    box.set_child_at_index(child, i);
            });
        }
    }
}
