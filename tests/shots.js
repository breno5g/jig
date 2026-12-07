// Checks and screenshots of the approved states, inside a headless GNOME Shell.
// Run through tests/shots.sh, which keeps it away from the running session.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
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

// Fake tray apps, by Id. Discord's real Id and empty title; "my-tool" has no desktop file.
const FAKES = {
    'steam': ['Steam', 'input-gaming-symbolic'],
    'discord_status_icon_1': ['', 'user-available-symbolic'],
    'SyncThingy': ['SyncThingy', 'emblem-synchronizing-symbolic'],
    'indicator-solaar': ['Solaar', 'battery-good-symbolic'],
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

/** Ids of the tray icons in the top bar, left to right. */
function panelOrder() {
    const ids = new Map(Object.entries(Main.panel.statusArea)
        .filter(([role, b]) => role.startsWith('appindicator-') && b)
        .map(([, b]) => [b.container, b._indicator?.id]));
    return Main.panel._rightBox.get_children().filter(c => ids.has(c)).map(c => ids.get(c));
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

    for (const id of ['steam', 'discord_status_icon_1', 'SyncThingy', 'indicator-solaar', 'my-tool']) {
        start(id);
        await sleep(400);
    }
    await sleep(2500);
    check('first time: apps remembered in arrival order', settings.get_value('apps').deepUnpack().map(([id]) => id),
        ['steam', 'discord_status_icon_1', 'SyncThingy', 'indicator-solaar', 'my-tool']);
    check('names from desktop files, Electron id cleaned', settings.get_value('apps').deepUnpack().map(([, name]) => name),
        ['Steam', 'Discord', 'SyncThingy', 'Solaar', 'My Internal Monitoring Tool For The Build Farm Servers']);
    check('all running', settings.get_strv('running').length, 5);
    await shot('01-panel-arrival');

    const wanted = ['SyncThingy', 'discord_status_icon_1', 'steam', 'indicator-solaar', 'my-tool'];
    setOrder(wanted);
    await sleep(500);
    check('panel follows the set order', panelOrder(), wanted);
    await shot('02-panel-ordered');

    stop('steam');
    await sleep(1500);
    check('quit app leaves running', settings.get_strv('running').includes('steam'), false);
    check('quit app stays remembered', settings.get_value('apps').deepUnpack().map(([id]) => id), wanted);
    start('steam');
    await sleep(2500);
    check('restarted app takes its old place', panelOrder(), wanted);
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
