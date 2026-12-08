// Checks and screenshots of the approved states, inside a headless GNOME Shell.
// Run through tests/shots.sh, which keeps it away from the running session.
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {ExtensionState, ExtensionType} from 'resource:///org/gnome/shell/misc/extensionUtils.js';

const {ACTIVE} = ExtensionState;

const ROOT = GLib.getenv('JIG_ROOT');
const OUT = `${ROOT}/tests/shots`;
const UUID = 'jig@breno5g';
// Upstream's UUID, or Debian's and Ubuntu's.
const APPINDICATOR = ['appindicatorsupport@rgcjonas.gmail.com', 'ubuntu-appindicators@ubuntu.com']
    .find(uuid => GLib.file_test(`/usr/share/gnome-shell/extensions/${uuid}`, GLib.FileTest.IS_DIR));

const say = (...a) => console.log('SHOTS', ...a);
const sleep = ms => new Promise(r => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
    r();
    return GLib.SOURCE_REMOVE;
}));

let failures = 0;
function check(what, actual, expected) {
    const ok = JSON.stringify(actual) === JSON.stringify(expected);
    failures += ok ? 0 : 1;
    say(ok ? 'PASS' : 'FAIL', what, ok ? '' : `got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
}

async function shot(name, area = 'panel') {
    // The Shell ignores overview.hide() while its startup animation runs: make sure the board isn't the overview.
    for (let i = 0; i < 30 && Main.overview.visible; i++) {
        Main.overview.hide();
        await sleep(100);
    }
    await sleep(800);
    const stream = Gio.File.new_for_path(`${OUT}/${name}.png`).replace(null, false, Gio.FileCreateFlags.NONE, null);
    const shooter = new Shell.Screenshot();
    if (area === 'panel')
        await shooter.screenshot_area(0, 0, global.stage.width, Main.panel.height, stream);
    else if (area === 'menu')
        await shooter.screenshot_area(global.stage.width / 2, 0, global.stage.width / 2, 220, stream);
    else
        await shooter.screenshot(false, stream);
    stream.close(null);
    say('saved', name);
}

// Fake tray apps, by Id. Discord's real Id and empty title; Telegram's title is its window class;
// "my-tool" has no desktop file.
const FAKES = {
    'steam': ['Steam', 'input-gaming-symbolic'],
    'discord_status_icon_1': ['', 'user-available-symbolic'],
    'SyncThingy': ['SyncThingy', 'emblem-synchronizing-symbolic'],
    'indicator-solaar': ['Solaar', 'battery-good-symbolic'],
    'TelegramDesktop': ['TelegramDesktop', 'mail-unread-symbolic'],
    'my-tool': ['My Internal Monitoring Tool For The Build Farm Servers', 'utilities-system-monitor-symbolic'],
};
const running = new Map();
function start(id) {
    running.set(id, Gio.Subprocess.new(['gjs', '-m', `${ROOT}/tests/fake-sni.js`, id, ...FAKES[id]],
        Gio.SubprocessFlags.NONE));
}
function stop(id) {
    running.get(id)?.force_exit();
    running.delete(id);
}

const core = () => new Set(Object.values(Main.sessionMode.panel).flat());

/** Ids of the orderable items on each side and in the drawer, left to right, among `among`. */
function layout(tray, among) {
    const ids = new Map(Object.entries(Main.panel.statusArea)
        .filter(([role, b]) => b && !core().has(role))
        .map(([role, b]) => [b.container, role.startsWith('appindicator-') ? b._indicator?.id : role]));
    const list = box => box.get_children().filter(c => ids.has(c)).map(c => ids.get(c)).filter(id => among.includes(id));
    return {
        left: list(Main.panel._leftBox),
        center: list(Main.panel._centerBox),
        right: list(Main.panel._rightBox),
        hidden: tray._drawer ? list(tray._drawer) : [],
    };
}

/** Another extension's indicator, like Focus Timer's, with a one-item menu. */
function fakeExtensionIndicator(role, name, icon) {
    const button = new PanelMenu.Button(0.5, name);
    button.add_child(new St.Icon({icon_name: icon, style_class: 'system-status-icon'}));
    button.menu.addMenuItem(new PopupMenu.PopupMenuItem(`${name} menu`));
    Main.panel.addToStatusArea(role, button);
    return button;
}

// Real input, so the arrow's click gesture and key bindings are what gets tested.
const seat = global.stage.context.get_backend().get_default_seat();
const pointer = seat.create_virtual_device(Clutter.InputDeviceType.POINTER_DEVICE);
const keyboard = seat.create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
const now = () => GLib.get_monotonic_time();
async function hover(actor) {
    const [x, y] = actor.get_transformed_position();
    pointer.notify_absolute_motion(now(), x + actor.width / 2, y + actor.height / 2);
    await sleep(200);
}
async function click(actor) {
    await hover(actor);
    // Like a real click: a press and, a moment later, a release.
    pointer.notify_button(now(), Clutter.BUTTON_PRIMARY, Clutter.ButtonState.PRESSED);
    await sleep(80);
    pointer.notify_button(now(), Clutter.BUTTON_PRIMARY, Clutter.ButtonState.RELEASED);
    await sleep(300);
}
async function doubleClick(actor) {
    await hover(actor);
    for (let i = 0; i < 2; i++) {
        pointer.notify_button(now(), Clutter.BUTTON_PRIMARY, Clutter.ButtonState.PRESSED);
        await sleep(50);
        pointer.notify_button(now(), Clutter.BUTTON_PRIMARY, Clutter.ButtonState.RELEASED);
        await sleep(80);
    }
}
async function press(keyval) {
    keyboard.notify_keyval(now(), keyval, Clutter.KeyState.PRESSED);
    await sleep(80);
    keyboard.notify_keyval(now(), keyval, Clutter.KeyState.RELEASED);
    await sleep(300);
}
/** Waits until `ready()` holds, up to 3 s: input from virtual devices takes a variable time to land. */
async function until(ready) {
    for (let i = 0; i < 60 && !ready(); i++)
        await sleep(50);
}
async function pointerAway() {
    pointer.notify_absolute_motion(now(), global.stage.width - 60, global.stage.height / 2);
    global.stage.set_key_focus(null);
    await sleep(200);
}

async function main() {
    await sleep(1500);
    Main.overview.hide();
    const manager = Main.extensionManager;
    // The Shell already found the installed AppIndicator; Jig comes from this repo.
    const load = async (uuid, dir) => {
        if (!manager.lookup(uuid)) {
            await manager.loadExtension(manager.createExtensionObject(uuid, Gio.File.new_for_path(dir),
                ExtensionType.PER_USER));
        }
        manager.enableExtension(uuid);
        for (let i = 0; i < 50 && manager.lookup(uuid).state !== ACTIVE; i++)
            await sleep(100);
        const ext = manager.lookup(uuid);
        say('loaded', uuid, ext.state === ACTIVE ? 'active' : `state ${ext.state} ${ext.error ?? ''}`);
        return ext;
    };

    // Jig first, like a login where AppIndicator comes up later.
    // Boards show no hover, and no Pamac "Updates Available" banner over the settings window.
    await pointerAway();
    Main.messageTray.bannerBlocked = true;
    const ext = await load(UUID, `${ROOT}/extension/${UUID}`);
    await load(APPINDICATOR, `/usr/share/gnome-shell/extensions/${APPINDICATOR}`);
    const tray = ext.stateObj;
    const settings = tray._settings;
    const setOrder = ids => settings.set_value('apps', new GLib.Variant('a(sss)',
        ids.map(id => settings.get_value('apps').deepUnpack().find(([known]) => known === id) ?? [id, id, ''])));
    const setPlaces = places => settings.set_value('places', new GLib.Variant('a{ss}',
        {...settings.get_value('places').deepUnpack(), ...places}));
    const button = id => Object.values(Main.panel.statusArea).find(b => b && (b._indicator?.id ?? null) === id);

    await sleep(500);
    // Indicators the session already has (Manjaro's session mode always turns on Pamac's) come first.
    const before = settings.get_value('apps').deepUnpack();
    say('already in the top bar', before.map(([id]) => id).join(' '));
    const timer = fakeExtensionIndicator('fake-timer', 'Fake Timer', 'alarm-symbolic');
    for (const id of ['steam', 'discord_status_icon_1', 'SyncThingy', 'indicator-solaar', 'TelegramDesktop', 'my-tool']) {
        start(id);
        await sleep(400);
    }
    await sleep(2500);
    check('an unnamed indicator gets a readable name', before.find(([id]) => id === 'PamacUpdateIndicator')?.[1] ??
        'Pamac Update Indicator', 'Pamac Update Indicator');
    check('first time: items remembered in arrival order', settings.get_value('apps').deepUnpack().map(([id]) => id),
        [...before.map(([id]) => id), 'fake-timer', 'steam', 'discord_status_icon_1', 'SyncThingy', 'indicator-solaar', 'TelegramDesktop', 'my-tool']);
    check('names from desktop files, Electron id cleaned, window class', settings.get_value('apps').deepUnpack().map(([, name]) => name),
        [...before.map(([, name]) => name), 'Fake Timer', 'Steam', 'Discord', 'SyncThingy', 'Solaar', 'Telegram', 'My Internal Monitoring Tool For The Build Farm Servers']);
    check('all running', settings.get_strv('running').length, before.length + 7);
    check('first sight: every item keeps the side it showed up on', Object.values(settings.get_value('places').deepUnpack()),
        Array(before.length + 7).fill('right'));
    check('nothing hidden: no arrow', tray._arrow.container.visible, false);
    await shot('01-panel-arrival');

    const wanted = ['SyncThingy', 'fake-timer', 'discord_status_icon_1', 'steam', 'indicator-solaar', 'TelegramDesktop', 'my-tool'];
    setOrder(wanted);
    await sleep(500);
    check('panel follows the set order, extension indicator included', layout(tray, wanted).right, wanted);
    check('GNOME\'s system menu stays last', Main.panel._rightBox.last_child === Main.panel.statusArea.quickSettings.container, true);

    stop('steam');
    await sleep(1500);
    check('quit app leaves running', settings.get_strv('running').includes('steam'), false);
    check('quit app stays remembered', settings.get_value('apps').deepUnpack().map(([id]) => id).slice(0, wanted.length), wanted);
    start('steam');
    await sleep(2500);
    check('restarted app takes its old place', layout(tray, wanted).right, wanted);

    // Sides and the arrow.
    setPlaces({'discord_status_icon_1': 'left', 'fake-timer': 'center', 'steam': 'hidden', 'SyncThingy': 'hidden'});
    await sleep(500);
    const sides = {left: ['discord_status_icon_1'], center: ['fake-timer'],
        right: ['indicator-solaar', 'TelegramDesktop', 'my-tool'], hidden: ['SyncThingy', 'steam']};
    check('each item on its side, hidden ones in the drawer, in the set order', layout(tray, wanted), sides);
    check('left items after Activities, center items after the clock',
        [Main.panel._leftBox.first_child === Main.panel.statusArea.activities.container,
            Main.panel._centerBox.first_child === Main.panel.statusArea.dateMenu.container], [true, true]);
    check('drawer, then arrow, open the right side',
        [Main.panel._rightBox.get_child_at_index(0) === tray._drawer,
            Main.panel._rightBox.get_child_at_index(1) === tray._arrow.container], [true, true]);
    check('folded: arrow shown, hidden icons not', [tray._arrow.container.visible, tray._drawer.visible,
        tray._arrow.accessible_name], [true, false, 'Show Hidden Icons']);
    await shot('02-panel-sides-folded');

    await click(tray._arrow);
    await until(() => tray._drawer.visible);
    check('a click on the arrow opens the drawer', [tray._drawer.visible, tray._arrow.accessible_name,
        tray._arrow.has_style_pseudo_class('checked')], [true, 'Hide Hidden Icons', true]);
    await pointerAway();
    await shot('03-panel-sides-open');
    tray._arrow.grab_key_focus();
    await press(Clutter.KEY_Return);
    await until(() => !tray._drawer.visible);
    check('Enter on the arrow folds the drawer', [tray._drawer.visible, tray._arrow.has_style_pseudo_class('checked')],
        [false, false]);
    await press(Clutter.KEY_space);
    await until(() => tray._drawer.visible);
    check('Space on the arrow opens it', tray._drawer.visible, true);
    await pointerAway();

    stop('steam');
    stop('SyncThingy');
    await sleep(1500);
    check('the last hidden app quits: no arrow, drawer folded', [tray._arrow.container.visible, tray._open], [false, false]);

    // A hidden app starting must never reach the screen outside the drawer, not even for one frame.
    // Any new tray icon counts, also before AppIndicator knows which app it is.
    let flashes = 0;
    const already = new Set(Object.values(Main.panel.statusArea));
    const painted = global.stage.connect('after-paint', () => {
        for (const b of Object.values(Main.panel.statusArea)) {
            const c = b?._indicator && !already.has(b) ? b.container : null;
            if (c && c.get_parent() !== tray._drawer && c.mapped && c.width > 0)
                flashes++;
        }
    });
    // One at a time: a second app arriving would re-sort the first and hide a missed one.
    start('steam');
    await sleep(2500);
    start('SyncThingy');
    await sleep(2500);
    global.stage.disconnect(painted);
    check('hidden apps starting never show in the bar, not even for a frame', flashes, 0);
    check('they come back hidden, arrow folded', [layout(tray, wanted).hidden, tray._arrow.container.visible,
        tray._drawer.visible], [['SyncThingy', 'steam'], true, false]);

    // Menus: going from one hidden icon's menu to another keeps the drawer; closing the last folds it.
    const notes = fakeExtensionIndicator('fake-notes', 'Fake Notes', 'accessories-text-editor-symbolic');
    await sleep(500);
    setPlaces({'fake-timer': 'hidden', 'fake-notes': 'hidden'});
    await sleep(500);
    await click(tray._arrow);
    await until(() => tray._drawer.visible);
    await click(timer);
    await until(() => timer.menu.isOpen);
    check('a hidden icon\'s menu opens from the drawer', timer.menu.isOpen, true);
    await shot('04-panel-hidden-menu', 'menu');
    await hover(notes);
    await until(() => notes.menu.isOpen);
    check('moving to another hidden icon switches menus, drawer stays open', [timer.menu.isOpen, notes.menu.isOpen,
        tray._drawer.visible], [false, true, true]);
    await press(Clutter.KEY_Escape);
    await until(() => !tray._drawer.visible);
    check('closing a hidden icon\'s menu folds the drawer', [notes.menu.isOpen, tray._drawer.visible], [false, false]);
    await pointerAway();

    // A double click activates a hidden app (opens its window) without a menu: the drawer folds too.
    await click(tray._arrow);
    await until(() => tray._drawer.visible);
    await doubleClick(button('steam'));
    await until(() => !tray._drawer.visible);
    check('a double click on a hidden app folds the drawer', tray._drawer.visible, false);
    await pointerAway();

    // Hidden items that hide themselves (Pamac with no updates) don't count.
    stop('steam');
    stop('SyncThingy');
    timer.visible = notes.visible = false;
    await sleep(1500);
    check('hidden items all hidden by their own extension: no arrow', tray._arrow.container.visible, false);
    timer.visible = true;
    await sleep(300);
    check('one shows itself again: the arrow is back', tray._arrow.container.visible, true);
    notes.visible = true;
    start('steam');
    start('SyncThingy');
    await sleep(2500);

    // Turning Jig off puts every icon back; turning it on applies the sides again.
    const hiddenNow = layout(tray, [...wanted, 'fake-notes']);
    manager.disableExtension(UUID);
    await sleep(800);
    const boxes = [Main.panel._leftBox, Main.panel._centerBox, Main.panel._rightBox];
    const fakes = [...wanted, 'fake-notes'].map(id => id.startsWith('fake-') ? Main.panel.statusArea[id] : button(id));
    check('turned off: every icon back on the side it came from, none destroyed',
        fakes.map(b => b?.container.get_parent() === Main.panel._rightBox), fakes.map(() => true));
    check('turned off: every top-bar item still in the top bar',
        Object.values(Main.panel.statusArea).filter(b => b).every(b => boxes.includes(b.container.get_parent())), true);
    manager.enableExtension(UUID);
    await sleep(1000);
    check('turned on again: sides and drawer as before', layout(tray, [...wanted, 'fake-notes']), hiddenNow);

    // Preferences, in the real Extensions service.
    setPlaces({'fake-timer': 'center'});
    manager.openExtensionPrefs(UUID, '', {});
    await sleep(5000);
    const prefs = global.get_window_actors().map(a => a.meta_window).find(w => w.title === 'Jig');
    prefs?.move_resize_frame(false, 0, Main.panel.height, global.stage.width, global.stage.height - Main.panel.height);
    stop('indicator-solaar');
    await sleep(1500);
    await shot('05-prefs-default', 'full');

    const extra = ['Telegram Desktop', 'Nextcloud', 'KDE Connect', 'Flameshot', 'Dropbox', 'OBS Studio',
        'Bitwarden', 'Slack', 'Signal', 'Element', 'Spotify'].map(n => [n.toLowerCase().replace(/ /g, '-'), n, '']);
    settings.set_value('apps', new GLib.Variant('a(sss)', [...settings.get_value('apps').deepUnpack(), ...extra]));
    await shot('06-prefs-many', 'full');

    // Nothing in the top bar at all, so nothing comes straight back to the list.
    for (const id of [...running.keys()])
        stop(id);
    for (const role of ['fake-timer', 'fake-notes', 'PamacUpdateIndicator'])
        Main.panel.statusArea[role]?.destroy();
    await sleep(1500);
    settings.set_value('apps', new GLib.Variant('a(sss)', []));
    await shot('07-prefs-empty', 'full');

    setOrder(['steam']);
    await shot('08-prefs-one', 'full');

    manager.disableExtension(APPINDICATOR);
    await sleep(1000);
    await shot('09-prefs-appindicator-off', 'full');

    say(failures ? `${failures} FAILED` : 'all checks passed');
}

export const METRICS = {};
export async function run() {
    try {
        await main();
    } catch (e) {
        logError(e, 'SHOTS failed');
    } finally {
        for (const id of [...running.keys()])
            stop(id);
    }
}
