// A fake tray app for tests/shots.js: shows an icon through the StatusNotifierItem protocol until killed.
// Usage: gjs -m tests/fake-sni.js <Id> <Title> <icon name>
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const [Id, Title, IconName] = ARGV;
const iface = `<node><interface name="org.kde.StatusNotifierItem">
  <property name="Id" type="s" access="read"/>
  <property name="Title" type="s" access="read"/>
  <property name="Category" type="s" access="read"/>
  <property name="Status" type="s" access="read"/>
  <property name="IconName" type="s" access="read"/>
  <property name="Menu" type="o" access="read"/>
  <property name="ItemIsMenu" type="b" access="read"/>
  <method name="Activate"><arg name="x" type="i" direction="in"/><arg name="y" type="i" direction="in"/></method>
</interface></node>`;
const item = Gio.DBusExportedObject.wrapJSObject(iface,
    {Id, Title, IconName, Category: 'ApplicationStatus', Status: 'Active', Menu: '/Menu', ItemIsMenu: false,
    Activate: () => console.log('FAKE-SNI activated', Id)});
item.export(Gio.DBus.session, '/StatusNotifierItem');

// The watcher (AppIndicator) may not be up yet.
GLib.timeout_add(GLib.PRIORITY_DEFAULT, 200, () => {
    try {
        Gio.DBus.session.call_sync('org.kde.StatusNotifierWatcher', '/StatusNotifierWatcher',
            'org.kde.StatusNotifierWatcher', 'RegisterStatusNotifierItem',
            new GLib.Variant('(s)', ['/StatusNotifierItem']), null, Gio.DBusCallFlags.NONE, 1000, null);
        return GLib.SOURCE_REMOVE;
    } catch {
        return GLib.SOURCE_CONTINUE;
    }
});
new GLib.MainLoop(null, false).run();
