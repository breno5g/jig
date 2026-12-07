// Pure ordering logic, shared by the extension and tests/order.test.js.

/**
 * Returns the box's children with the tray icons in `order`; everything else keeps its place.
 * `idOf(child)` is the child's tray id, or null for anything that isn't a tray icon.
 */
export function arrange(children, idOf, order) {
    const rank = id => {
        const i = order.indexOf(id);
        return i < 0 ? order.length : i;
    };
    const tray = children.filter(c => idOf(c) !== null)
        .sort((a, b) => rank(idOf(a)) - rank(idOf(b)));
    let next = 0;
    return children.map(c => idOf(c) === null ? c : tray[next++]);
}

/**
 * The remembered apps ([id, name, icon], left to right) after seeing `seen` in the top bar:
 * new apps go to the end, known ones get their current name and icon.
 */
export function remember(apps, seen) {
    const out = apps.map(app => [...app]);
    for (const {id, name, icon} of seen) {
        const known = out.find(([knownId]) => knownId === id);
        if (known)
            known.splice(1, 2, name, icon);
        else
            out.push([id, name, icon]);
    }
    return out;
}

/** `apps` with the app `id` moved to `index`. */
export function move(apps, id, index) {
    const out = apps.filter(([knownId]) => knownId !== id);
    const app = apps.find(([knownId]) => knownId === id);
    if (app)
        out.splice(index, 0, app);
    return out;
}

/** A readable name from a panel role: "PamacUpdateIndicator" → "Pamac Update Indicator", "/a/b/drive-menu" → "drive menu". */
export function roleName(role) {
    return role.split('/').pop().replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ').trim() || role;
}
