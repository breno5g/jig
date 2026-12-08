import Atk from 'gi://Atk';
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Shell from 'gi://Shell';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import {remember, roleName, split} from './order.js';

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

/**
 * The top-bar button that shows and hides the hidden icons, built like GNOME 48's Activities button:
 * GNOME 48 has neither the class binding pool nor the click gesture that GNOME 51's uses.
 */
class Arrow extends PanelMenu.Button {
    static {
        GObject.registerClass(this);
    }

    vfunc_event(event) {
        const type = event.type();
        if (type === Clutter.EventType.BUTTON_RELEASE || type === Clutter.EventType.TOUCH_END)
            this._onToggle();
        // Not super: GNOME 51's PanelMenu.Button has no vfunc_event.
        return Clutter.EVENT_PROPAGATE;
    }

    vfunc_key_release_event(event) {
        const key = event.get_key_symbol();
        if (key !== Clutter.KEY_Return && key !== Clutter.KEY_space)
            return super.vfunc_key_release_event(event);
        this._onToggle();
        return Clutter.EVENT_STOP;
    }

    _init(onToggle) {
        super._init(0.5, null, true);
        this._onToggle = onToggle;
        this.accessible_role = Atk.Role.TOGGLE_BUTTON;
        this._icon = new St.Icon({style_class: 'system-status-icon'});
        this.add_child(this._icon);
    }

    setOpen(open) {
        this._icon.icon_name = open ? 'pan-end-symbolic' : 'pan-start-symbolic';
        this.accessible_name = open ? 'Hide Hidden Icons' : 'Show Hidden Icons';
        if (open) {
            this.add_style_pseudo_class('checked');
            this.add_accessible_state(Atk.StateType.CHECKED);
        } else {
            this.remove_style_pseudo_class('checked');
            this.remove_accessible_state(Atk.StateType.CHECKED);
        }
    }
}

/** Puts `children` first in `box`, in this order, taking them from wherever they are. */
function fill(box, children) {
    children.forEach((child, i) => {
        if (box.get_child_at_index(i) === child)
            return;
        if (child.get_parent() === box) {
            box.set_child_at_index(child, i);
        } else {
            child.get_parent()?.remove_child(child);
            box.insert_child_at_index(child, i);
        }
    });
}

export default class JigExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._boxes = {left: Main.panel._leftBox, center: Main.panel._centerBox, right: Main.panel._rightBox};
        // Hidden icons live here, so their own extensions keep control of their visibility.
        this._drawer = new St.BoxLayout();
        this._arrow = new Arrow(() => this._setOpen(!this._open));
        this._setOpen(false);
        // Where each item was when first seen, to put it back on disable.
        this._home = new Map();
        this._watched = new WeakSet();
        this._stopped = false;
        this._signals = [...Object.values(this._boxes), this._drawer].flatMap(box => [
            [box, box.connect('child-added', () => this._queue())],
            [box, box.connect('child-removed', () => this._queue())],
        ]);
        for (const box of Object.values(this._boxes)) {
            // Shutting down destroys the panel without disabling extensions.
            this._signals.push([box, box.connect('destroy', () => this._stop())]);
        }
        for (const key of ['apps', 'places'])
            this._signals.push([this._settings, this._settings.connect(`changed::${key}`, () => this._queue())]);
        this._queue();
    }

    disable() {
        this._stop();
        for (const [object, id] of this._signals)
            object.disconnect(id);
        // Put back what was moved before the drawer goes: destroying it would destroy other extensions' icons.
        for (const button of Object.values(Main.panel.statusArea)) {
            if (!button)
                continue;
            button.disconnectObject(this);
            button.menu?.disconnectObject(this);
            button._indicator?.disconnectObject(this);
            const home = this._boxes[this._home.get(button.container)];
            if (home && button.container.get_parent() !== home) {
                button.container.get_parent()?.remove_child(button.container);
                home.insert_child_at_index(button.container, home === this._boxes.right ? 0 : -1);
            }
        }
        this._arrow.destroy();
        this._drawer.destroy();
        // Nothing is ordered while disabled, so the preferences show every app as not running.
        this._settings.set_strv('running', []);
        this._settings = this._boxes = this._signals = this._drawer = this._arrow = this._home = null;
    }

    _stop() {
        this._stopped = true;
        for (const source of [this._idle, this._fold, this._click]) {
            if (source)
                GLib.source_remove(source);
        }
        this._idle = this._fold = this._click = null;
    }

    _setOpen(open) {
        this._open = open;
        this._drawer.visible = open;
        this._arrow.setOpen(open);
    }

    /** Icons arrive one by one at login; sort once they settle, before the next frame, so a hidden icon never flashes. */
    _queue() {
        if (this._stopped)
            return;
        this._idle ??= GLib.idle_add(GLib.PRIORITY_HIGH_IDLE, () => {
            this._idle = null;
            this._sync();
            return GLib.SOURCE_REMOVE;
        });
    }

    /** Re-sync when an item shows or hides itself; fold the drawer when a hidden item's menu closes. */
    _watch(button) {
        if (this._watched.has(button))
            return;
        this._watched.add(button);
        button.connectObject('notify::visible', () => this._queue(), this);
        // shortcut: AppIndicator's private _indicator says when it knows the app; recheck when AppIndicator changes.
        button._indicator?.connectObject('ready', () => this._queue(), 'reset', () => this._queue(), this);
        button.menu?.connectObject('open-state-changed', (_menu, open) => {
            if (!open && this._drawer.contains(button))
                this._foldLater();
        }, this);
        // Activating a hidden app (a double click opens its window) opens no menu, so nothing above folds the drawer.
        button.connectObject('button-release-event', () => {
            if (this._drawer.contains(button))
                this._foldAfterClick();
            return Clutter.EVENT_PROPAGATE;
        }, this);
    }

    _foldAfterClick() {
        if (this._stopped)
            return;
        // AppIndicator holds a single click's menu back for a double-click time: check once it would be open.
        const wait = global.stage.context.get_settings().double_click_time + 100;
        this._click ??= GLib.timeout_add(GLib.PRIORITY_DEFAULT, wait, () => {
            this._click = null;
            this._foldLater();
            return GLib.SOURCE_REMOVE;
        });
    }

    _foldLater() {
        if (this._stopped)
            return;
        // Going from one hidden icon's menu to the next closes the first: fold only once none is open.
        this._fold ??= GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._fold = null;
            if (!this._drawer.get_children().some(c => c.child?.menu?.isOpen))
                this._setOpen(false);
            return GLib.SOURCE_REMOVE;
        });
    }

    _sync() {
        // GNOME's own items (Activities, clock, system menu…) keep their places.
        const core = new Set(Object.values(Main.sessionMode.panel).flat());
        const homes = new Map(Object.entries(this._boxes).map(([place, box]) => [box, place]));
        const places = this._settings.get_value('places').deepUnpack();
        let newPlaces = false;
        const seen = new Map();
        const pending = [];
        for (const [role, button] of Object.entries(Main.panel.statusArea)) {
            if (!button || core.has(role))
                continue;
            this._watch(button);
            const {container} = button;
            if (!this._home.has(container)) {
                const home = homes.get(container.get_parent());
                // Somewhere that isn't the top bar's own boxes: leave it alone.
                if (!home)
                    continue;
                this._home.set(container, home);
            }
            const item = panelItem(role, button);
            if (!item) {
                // AppIndicator shows an icon a moment before it knows the app: keep it out of sight until then.
                if (role.startsWith(TRAY_PREFIX))
                    pending.push(container);
                continue;
            }
            if (!(item.id in places)) {
                // An app gets the side it first showed up on, so nothing moves until the author says so.
                places[item.id] = this._home.get(container);
                newPlaces = true;
            }
            seen.set(container, item);
        }
        for (const container of [...this._home.keys()]) {
            if (!seen.has(container) && !pending.includes(container))
                this._home.delete(container);
        }
        if (newPlaces)
            this._settings.set_value('places', new GLib.Variant('a{ss}', places));

        const known = this._settings.get_value('apps').deepUnpack();
        const apps = remember(known, seen.values());
        if (JSON.stringify(apps) !== JSON.stringify(known))
            this._settings.set_value('apps', new GLib.Variant('a(sss)', apps));

        const running = [...new Set([...seen.values()].map(app => app.id))];
        if (running.join('\n') !== this._settings.get_strv('running').join('\n'))
            this._settings.set_strv('running', running);

        const {left, center, right, hidden} = split([...seen.keys()], c => seen.get(c).id,
            apps.map(([id]) => id), places);
        const ours = new Set([...seen.keys(), ...pending, this._drawer, this._arrow.container]);
        const [otherLeft, otherCenter, otherRight] = Object.values(this._boxes)
            .map(box => box.get_children().filter(c => !ours.has(c)));
        fill(this._boxes.left, [...otherLeft, ...left]);
        fill(this._boxes.center, [...otherCenter, ...center]);
        fill(this._boxes.right, [this._drawer, this._arrow.container, ...right, ...otherRight]);
        fill(this._drawer, [...hidden, ...pending]);

        const anyHidden = hidden.some(c => c.visible && c.child?.visible);
        this._arrow.container.visible = anyHidden;
        if (!anyHidden && this._open)
            this._setOpen(false);
    }
}
