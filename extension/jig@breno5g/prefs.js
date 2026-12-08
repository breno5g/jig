import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';
import {dropOn, move, split} from './order.js';

// Debian and Ubuntu package AppIndicator under Ubuntu's UUID.
const APPINDICATORS = ['appindicatorsupport@rgcjonas.gmail.com', 'ubuntu-appindicators@ubuntu.com'];
const APPINDICATOR_PAGE = 'https://extensions.gnome.org/extension/615/';
const ACTIVE = 1; // ExtensionState.ACTIVE
const DESCRIPTION = 'Each section reads left to right, as in the top bar. Drag an app to move it, within a section or to another one.';
const SECTIONS = [
    ['left', 'Left', 'Next to Activities.'],
    ['center', 'Center', 'Next to the clock.'],
    ['right', 'Right', 'Next to the system menu.'],
    ['hidden', 'Hidden', 'Behind the arrow in the top bar. Click it to show them.'],
];

function appIcon(icon) {
    try {
        if (icon)
            return new Gtk.Image({gicon: Gio.Icon.new_for_string(icon), icon_size: Gtk.IconSize.LARGE});
    } catch (e) {
        console.warn(`Jig: bad icon ${icon}: ${e.message}`);
    }
    // The full-colour fallback sits better among app icons than the symbolic one.
    return new Gtk.Image({icon_name: 'application-x-executable', icon_size: Gtk.IconSize.LARGE});
}

export default class JigPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        // Loose icons in the extension's icons/ folder, so "jig-symbolic" resolves (and recolours) like a theme icon.
        Gtk.IconTheme.get_for_display(Gdk.Display.get_default()).add_search_path(`${this.path}/icons`);
        const settings = this.getSettings();
        const page = new Adw.PreferencesPage();
        window.add(page);

        const read = () => settings.get_value('apps').deepUnpack();
        const readPlaces = () => settings.get_value('places').deepUnpack();
        let focusId = null;
        const save = (apps, places, id) => {
            focusId = id;
            settings.set_value('places', new GLib.Variant('a{ss}', places));
            settings.set_value('apps', new GLib.Variant('a(sss)', apps));
        };

        const sections = SECTIONS.map(([place, title, description]) => {
            const group = new Adw.PreferencesGroup({title, description});
            const list = new Gtk.ListBox({selection_mode: Gtk.SelectionMode.NONE, css_classes: ['boxed-list']});
            // Rows take drops themselves; this catches drops on an empty section.
            const drop = Gtk.DropTarget.new(GObject.TYPE_STRING, Gdk.DragAction.MOVE);
            drop.connect('drop', (_target, dragged) => {
                const apps = read();
                save(move(apps, dragged, apps.length), {...readPlaces(), [dragged]: place}, dragged);
                return true;
            });
            list.add_controller(drop);
            group.add(list);
            page.add(group);
            return {place, group, list};
        });

        const empty = new Adw.PreferencesGroup();
        empty.add(new Adw.StatusPage({
            icon_name: 'jig-symbolic',
            title: 'No Tray Icons Yet',
            description: 'Apps and extensions show up here once their icon appears in the top bar.',
            css_classes: ['compact'],
        }));
        page.add(empty);

        const forget = (apps, places, id) => {
            const index = apps.findIndex(([knownId]) => knownId === id);
            const gone = apps[index];
            const {[id]: place, ...rest} = places;
            save(apps.toSpliced(index, 1), rest, null);
            const toast = new Adw.Toast({title: `${gone[1]} forgotten`, button_label: 'Undo', use_markup: false});
            toast.connect('button-clicked', () => {
                const now = read();
                if (!now.some(([knownId]) => knownId === id))
                    save(now.toSpliced(index, 0, gone), place ? {...readPlaces(), [id]: place} : readPlaces(), id);
            });
            window.add_toast(toast);
        };

        /** The row for `section[i]`, an app in `place`; `apps` and `places` are everything, as saved. */
        const makeRow = (apps, places, place, section, i, running) => {
            const [id, name, icon] = section[i];
            const indexOf = appId => apps.findIndex(([knownId]) => knownId === appId);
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
            action('up', i > 0, () => save(move(apps, id, indexOf(section[i - 1][0])), places, id));
            action('down', i < section.length - 1, () => save(move(apps, id, indexOf(section[i + 1][0])), places, id));
            for (const [other] of SECTIONS)
                action(`to-${other}`, other !== place, () => save(move(apps, id, apps.length), {...places, [id]: other}, id));
            action('forget', true, () => forget(apps, places, id));
            row.insert_action_group('row', actions);

            const menu = new Gio.Menu();
            const within = new Gio.Menu();
            within.append('Move Up', 'row.up');
            within.append('Move Down', 'row.down');
            menu.append_section(null, within);
            const sides = new Gio.Menu();
            for (const [other, title] of SECTIONS) {
                if (other !== place)
                    sides.append(`Move to ${title}`, `row.to-${other}`);
            }
            menu.append_section(null, sides);
            // A running app would come straight back at the end of the list.
            if (!running.has(id)) {
                const forgetSection = new Gio.Menu();
                forgetSection.append('Forget', 'row.forget');
                menu.append_section(null, forgetSection);
            }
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
                save(...dropOn(apps, places, dragged, id), dragged);
                return true;
            });
            row.add_controller(drop);

            return [row, button];
        };

        const rebuild = () => {
            const apps = read();
            const places = readPlaces();
            const running = new Set(settings.get_strv('running'));
            const bySection = split(apps, ([id]) => id, apps.map(([id]) => id), places);
            let focus = null;
            for (const {place, list} of sections) {
                list.remove_all();
                // remove_all() takes the placeholder away too.
                list.set_placeholder(new Gtk.Label({
                    label: 'Drag an app here',
                    margin_top: 18,
                    margin_bottom: 18,
                    css_classes: ['dim-label'],
                }));
                bySection[place].forEach(([id], i, section) => {
                    const [row, button] = makeRow(apps, places, place, section, i, running);
                    list.append(row);
                    if (id === focusId)
                        focus = button;
                });
            }
            const any = apps.length > 0;
            for (const {group} of sections)
                group.visible = any;
            empty.visible = !any;
            page.description = any ? DESCRIPTION : '';
            // Keep keyboard focus on the moved app, so Move Up can be repeated.
            focus?.grab_focus();
            focusId = null;
        };
        // One save writes two keys: rebuild once, after both.
        let rebuildSource = null;
        const queueRebuild = () => {
            rebuildSource ??= GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
                rebuildSource = null;
                rebuild();
                return GLib.SOURCE_REMOVE;
            });
        };

        const banner = new Adw.Banner();
        page.banner = banner;
        // Straight to the Shell: this window runs inside the org.gnome.Shell.Extensions service itself.
        const shell = Gio.DBusProxy.new_for_bus_sync(Gio.BusType.SESSION,
            Gio.DBusProxyFlags.DO_NOT_LOAD_PROPERTIES | Gio.DBusProxyFlags.DO_NOT_AUTO_START, null,
            'org.gnome.Shell', '/org/gnome/Shell', 'org.gnome.Shell.Extensions', null);
        // The installed AppIndicator's UUID, or null.
        let installed = null;
        const checkAppIndicator = () => shell.call('ListExtensions', null,
            Gio.DBusCallFlags.NONE, -1, null, (proxy, result) => {
                try {
                    const [all] = proxy.call_finish(result).recursiveUnpack();
                    const found = APPINDICATORS.map(uuid => all[uuid]).filter(Boolean);
                    installed = found[0]?.uuid ?? null;
                    banner.title = installed
                        ? 'Tray icons need the AppIndicator extension, which is off'
                        : 'Tray icons need the AppIndicator extension, which isn’t installed';
                    banner.button_label = installed ? 'Turn On' : 'Get It';
                    banner.revealed = !found.some(info => info.state === ACTIVE);
                } catch (e) {
                    console.error(`Jig: couldn't check the AppIndicator extension: ${e.message}`);
                }
            });
        banner.connect('button-clicked', () => {
            if (installed) {
                shell.call('EnableExtension', new GLib.Variant('(s)', [installed]),
                    Gio.DBusCallFlags.NONE, -1, null, (proxy, result) => {
                        try {
                            proxy.call_finish(result);
                        } catch (e) {
                            console.error(`Jig: couldn't turn on AppIndicator: ${e.message}`);
                        }
                    });
            } else {
                new Gtk.UriLauncher({uri: APPINDICATOR_PAGE}).launch(window, null, null);
            }
        });

        const signals = [
            ...['apps', 'places', 'running'].map(key => [settings, settings.connect(`changed::${key}`, queueRebuild)]),
            [shell, shell.connect('g-signal', (_proxy, _sender, signal, params) => {
                if (signal === 'ExtensionStateChanged' && APPINDICATORS.includes(params.deepUnpack()[0]))
                    checkAppIndicator();
            })],
        ];
        window.connect('close-request', () => {
            for (const [object, id] of signals)
                object.disconnect(id);
            if (rebuildSource)
                GLib.source_remove(rebuildSource);
        });

        rebuild();
        checkAppIndicator();
    }
}
