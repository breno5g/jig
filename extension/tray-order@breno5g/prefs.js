import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';
import {move} from './order.js';

const APPINDICATOR = 'appindicatorsupport@rgcjonas.gmail.com';
const APPINDICATOR_PAGE = 'https://extensions.gnome.org/extension/615/';
const ACTIVE = 1; // ExtensionState.ACTIVE

function appIcon(icon) {
    try {
        if (icon)
            return new Gtk.Image({gicon: Gio.Icon.new_for_string(icon), icon_size: Gtk.IconSize.LARGE});
    } catch (e) {
        console.warn(`Tray Order: bad icon ${icon}: ${e.message}`);
    }
    // The full-colour fallback sits better among app icons than the symbolic one.
    return new Gtk.Image({icon_name: 'application-x-executable', icon_size: Gtk.IconSize.LARGE});
}

export default class TrayOrderPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const page = new Adw.PreferencesPage();
        window.add(page);

        const group = new Adw.PreferencesGroup({
            title: 'Tray Icons',
            description: 'Left to right, as in the top bar. Drag a row to move it.',
        });
        const list = new Gtk.ListBox({selection_mode: Gtk.SelectionMode.NONE, css_classes: ['boxed-list']});
        group.add(list);
        page.add(group);

        const empty = new Adw.PreferencesGroup();
        empty.add(new Adw.StatusPage({
            icon_name: 'preferences-desktop-apps-symbolic',
            title: 'No Tray Icons Yet',
            description: 'Apps and extensions show up here once their icon appears in the top bar.',
            css_classes: ['compact'],
        }));
        page.add(empty);

        const read = () => settings.get_value('apps').deepUnpack();
        let focusId = null;
        const save = (apps, id) => {
            focusId = id;
            settings.set_value('apps', new GLib.Variant('a(sss)', apps));
        };

        const forget = (apps, index) => {
            const gone = apps[index];
            save(apps.filter((_app, i) => i !== index), null);
            const toast = new Adw.Toast({title: `${gone[1]} forgotten`, button_label: 'Undo', use_markup: false});
            toast.connect('button-clicked', () => {
                const now = read();
                if (!now.some(([id]) => id === gone[0]))
                    save(now.toSpliced(index, 0, gone), gone[0]);
            });
            window.add_toast(toast);
        };

        const makeRow = (apps, index, running) => {
            const [id, name, icon] = apps[index];
            const row = new Adw.ActionRow({
                title: name,
                subtitle: running.has(id) ? '' : 'Not running',
                use_markup: false,
                title_lines: 1,
            });
            // Each prefix goes before the previous one: the handle ends up leftmost, as in Settings › Search.
            row.add_prefix(appIcon(icon));
            row.add_prefix(new Gtk.Image({icon_name: 'list-drag-handle-symbolic', css_classes: ['dim-label']}));

            const actions = new Gio.SimpleActionGroup();
            const action = (actionName, enabled, activate) => {
                const a = new Gio.SimpleAction({name: actionName, enabled});
                a.connect('activate', activate);
                actions.add_action(a);
            };
            action('up', index > 0, () => save(move(apps, id, index - 1), id));
            action('down', index < apps.length - 1, () => save(move(apps, id, index + 1), id));
            action('forget', true, () => forget(apps, index));
            row.insert_action_group('row', actions);

            const menu = new Gio.Menu();
            menu.append('Move Up', 'row.up');
            menu.append('Move Down', 'row.down');
            // A running app would come straight back at the end of the list.
            if (!running.has(id))
                menu.append('Forget', 'row.forget');
            const button = new Gtk.MenuButton({
                icon_name: 'view-more-symbolic',
                menu_model: menu,
                valign: Gtk.Align.CENTER,
                tooltip_text: `More for ${name}`,
                css_classes: ['flat'],
            });
            row.add_suffix(button);

            let hotspot = [0, 0];
            const drag = new Gtk.DragSource({actions: Gdk.DragAction.MOVE});
            drag.connect('prepare', (_source, x, y) => {
                hotspot = [x, y];
                return Gdk.ContentProvider.new_for_value(id);
            });
            drag.connect('drag-begin', source => source.set_icon(Gtk.WidgetPaintable.new(row), ...hotspot));
            row.add_controller(drag);

            const drop = Gtk.DropTarget.new(GObject.TYPE_STRING, Gdk.DragAction.MOVE);
            drop.connect('drop', (_target, dragged) => {
                save(move(apps, dragged, index), dragged);
                return true;
            });
            row.add_controller(drop);

            return [row, button];
        };

        const rebuild = () => {
            const apps = read();
            const running = new Set(settings.get_strv('running'));
            list.remove_all();
            let focus = null;
            apps.forEach(([id], index) => {
                const [row, button] = makeRow(apps, index, running);
                list.append(row);
                if (id === focusId)
                    focus = button;
            });
            group.visible = apps.length > 0;
            empty.visible = !group.visible;
            // Keep keyboard focus on the moved app, so Move Up can be repeated.
            focus?.grab_focus();
            focusId = null;
        };

        const banner = new Adw.Banner();
        page.banner = banner;
        // Straight to the Shell: this window runs inside the org.gnome.Shell.Extensions service itself.
        const shell = Gio.DBusProxy.new_for_bus_sync(Gio.BusType.SESSION,
            Gio.DBusProxyFlags.DO_NOT_LOAD_PROPERTIES | Gio.DBusProxyFlags.DO_NOT_AUTO_START, null,
            'org.gnome.Shell', '/org/gnome/Shell', 'org.gnome.Shell.Extensions', null);
        let installed = true;
        const checkAppIndicator = () => shell.call('GetExtensionInfo', new GLib.Variant('(s)', [APPINDICATOR]),
            Gio.DBusCallFlags.NONE, -1, null, (proxy, result) => {
                try {
                    const [info] = proxy.call_finish(result).recursiveUnpack();
                    installed = 'state' in info;
                    banner.title = installed
                        ? 'Tray icons need the AppIndicator extension, which is off'
                        : 'Tray icons need the AppIndicator extension, which isn’t installed';
                    banner.button_label = installed ? 'Turn On' : 'Get It';
                    banner.revealed = info.state !== ACTIVE;
                } catch (e) {
                    console.error(`Tray Order: couldn't check the AppIndicator extension: ${e.message}`);
                }
            });
        banner.connect('button-clicked', () => {
            if (installed) {
                shell.call('EnableExtension', new GLib.Variant('(s)', [APPINDICATOR]),
                    Gio.DBusCallFlags.NONE, -1, null, (proxy, result) => {
                        try {
                            proxy.call_finish(result);
                        } catch (e) {
                            console.error(`Tray Order: couldn't turn on AppIndicator: ${e.message}`);
                        }
                    });
            } else {
                new Gtk.UriLauncher({uri: APPINDICATOR_PAGE}).launch(window, null, null);
            }
        });

        const signals = [
            [settings, settings.connect('changed::apps', rebuild)],
            [settings, settings.connect('changed::running', rebuild)],
            [shell, shell.connect('g-signal', (_proxy, _sender, signal, params) => {
                if (signal === 'ExtensionStateChanged' && params.deepUnpack()[0] === APPINDICATOR)
                    checkAppIndicator();
            })],
        ];
        window.connect('close-request', () => {
            for (const [object, id] of signals)
                object.disconnect(id);
        });

        rebuild();
        checkAppIndicator();
    }
}
