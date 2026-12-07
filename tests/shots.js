// Checks and screenshots of the approved states, inside a headless GNOME Shell.
// Run through tests/shots.sh, which keeps it away from the running session.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import {ExtensionState, ExtensionType} from 'resource:///org/gnome/shell/misc/extensionUtils.js';

const {ACTIVE} = ExtensionState;

const ROOT = GLib.getenv('TRAY_ORDER_ROOT');
const OUT = `${ROOT}/tests/shots`;
const UUID = 'tray-order@breno5g';
const APPINDICATOR = 'appindicatorsupport@rgcjonas.gmail.com';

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
    await sleep(800);
    const stream = Gio.File.new_for_path(`${OUT}/${name}.png`).replace(null, false, Gio.FileCreateFlags.NONE, null);
    const shooter = new Shell.Screenshot();
    if (area === 'panel')
        await shooter.screenshot_area(global.stage.width - 520, 0, 520, Main.panel.height, stream);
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

/** Ids of the orderable items in the top bar, left to right, among `among`. */
function panelOrder(among) {
    const ids = new Map(Object.entries(Main.panel.statusArea)
        .filter(([role, b]) => b && !core().has(role))
        .map(([role, b]) => [b.container, role.startsWith('appindicator-') ? b._indicator?.id : role]));
    return Main.panel._rightBox.get_children().filter(c => ids.has(c)).map(c => ids.get(c)).filter(id => among.includes(id));
}

/** Another extension's indicator, like Focus Timer's. */
function fakeExtensionIndicator() {
    const button = new PanelMenu.Button(0.5, 'Fake Timer', true);
    button.add_child(new St.Icon({icon_name: 'alarm-symbolic', style_class: 'system-status-icon'}));
    Main.panel.addToStatusArea('fake-timer', button);
}

async function main() {
    await sleep(1500);
    Main.overview.hide();
    const manager = Main.extensionManager;
    // The Shell already found the installed AppIndicator; Tray Order comes from this repo.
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

    // Tray Order first, like a login where AppIndicator comes up later.
    const ext = await load(UUID, `${ROOT}/extension/${UUID}`);
    await load(APPINDICATOR, `/usr/share/gnome-shell/extensions/${APPINDICATOR}`);
    const settings = ext.stateObj._settings;
    const setOrder = ids => settings.set_value('apps', new GLib.Variant('a(sss)',
        ids.map(id => settings.get_value('apps').deepUnpack().find(([known]) => known === id) ?? [id, id, ''])));

    await sleep(500);
    // Indicators the session already has (Manjaro's session mode always turns on Pamac's) come first.
    const before = settings.get_value('apps').deepUnpack();
    say('already in the top bar', before.map(([id]) => id).join(' '));
    fakeExtensionIndicator();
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
    await shot('01-panel-arrival');

    const wanted = ['SyncThingy', 'fake-timer', 'discord_status_icon_1', 'steam', 'indicator-solaar', 'TelegramDesktop', 'my-tool'];
    setOrder(wanted);
    await sleep(500);
    check('panel follows the set order, extension indicator included', panelOrder(wanted), wanted);
    check('GNOME\'s system menu stays last', Main.panel._rightBox.last_child === Main.panel.statusArea.quickSettings.container, true);
    await shot('02-panel-ordered');

    stop('steam');
    await sleep(1500);
    check('quit app leaves running', settings.get_strv('running').includes('steam'), false);
    check('quit app stays remembered', settings.get_value('apps').deepUnpack().map(([id]) => id).slice(0, wanted.length), wanted);
    start('steam');
    await sleep(2500);
    check('restarted app takes its old place', panelOrder(wanted), wanted);
    await shot('03-panel-steam-back');

    // Preferences, in the real Extensions service.
    manager.openExtensionPrefs(UUID, '', {});
    await sleep(5000);
    stop('indicator-solaar');
    await sleep(1500);
    await shot('04-prefs-default', 'full');

    const extra = ['Telegram Desktop', 'Nextcloud', 'KDE Connect', 'Flameshot', 'Dropbox', 'OBS Studio',
        'Bitwarden', 'Slack', 'Signal', 'Element', 'Spotify'].map(n => [n.toLowerCase().replace(/ /g, '-'), n, '']);
    settings.set_value('apps', new GLib.Variant('a(sss)', [...settings.get_value('apps').deepUnpack(), ...extra]));
    await shot('05-prefs-many', 'full');

    for (const id of [...running.keys()])
        stop(id);
    await sleep(1500);
    settings.set_value('apps', new GLib.Variant('a(sss)', []));
    await shot('06-prefs-empty', 'full');

    setOrder(['steam']);
    await shot('07-prefs-one', 'full');

    manager.disableExtension(APPINDICATOR);
    await sleep(1000);
    await shot('08-prefs-appindicator-off', 'full');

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
