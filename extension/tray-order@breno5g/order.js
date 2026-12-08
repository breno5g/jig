// Pure ordering logic, shared by the extension and tests/order.test.js.

/** Where an item can go: a side of the top bar, or behind the arrow. */
export const PLACES = ['left', 'center', 'right', 'hidden'];

/** The place of `id` in `places` (id → place); none, or a bad one, means 'right'. */
export function placeOf(places, id) {
    return PLACES.includes(places[id]) ? places[id] : 'right';
}

/** `items` split by their place in `places`, each list in `order`. Ids missing from `order` go last, in the order given. */
export function split(items, idOf, order, places) {
    const rank = id => {
        const i = order.indexOf(id);
        return i < 0 ? order.length : i;
    };
    const out = Object.fromEntries(PLACES.map(place => [place, []]));
    for (const item of [...items].sort((a, b) => rank(idOf(a)) - rank(idOf(b))))
        out[placeOf(places, idOf(item))].push(item);
    return out;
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

/**
 * [apps, places] after dropping app `dragged` on the row of app `target`: within a section it
 * takes that row's slot, from another section it lands just above it, in the row's section.
 */
export function dropOn(apps, places, dragged, target) {
    const ids = apps.map(([id]) => id);
    const to = ids.indexOf(target);
    const from = ids.indexOf(dragged);
    const place = placeOf(places, target);
    const index = placeOf(places, dragged) === place || from < 0 || from > to ? to : to - 1;
    return [move(apps, dragged, index), {...places, [dragged]: place}];
}
