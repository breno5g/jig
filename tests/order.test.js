// Run with: gjs -m tests/order.test.js
import {dropOn, move, remember, roleName, split} from '../extension/tray-order@breno5g/order.js';

const eq = (actual, expected, what) => {
    if (JSON.stringify(actual) !== JSON.stringify(expected))
        throw new Error(`${what}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
};

// Items are split by place, each place in the set order.
const idOf = item => item.id;
const ids = out => Object.fromEntries(Object.entries(out).map(([place, items]) => [place, items.map(idOf)]));
const items = ['A', 'B', 'C', 'D', 'E'].map(id => ({id}));
eq(ids(split(items, idOf, ['E', 'D', 'C', 'B', 'A'], {A: 'left', B: 'hidden', D: 'hidden', E: 'center'})),
    {left: ['A'], center: ['E'], right: ['C'], hidden: ['D', 'B']}, 'split by place, in order');
eq(ids(split(items, idOf, ['C'], {})).right, ['C', 'A', 'B', 'D', 'E'], 'no place means right; unknown ids last, as given');
eq(ids(split(items, idOf, [], {A: 'top', B: ''})).right[0], 'A', 'a bad place means right');
eq(ids(split([{id: 'A'}, {id: 'A'}], idOf, ['A'], {A: 'hidden'})).hidden, ['A', 'A'], 'two items with one id');
eq(ids(split([], idOf, ['A'], {})), {left: [], center: [], right: [], hidden: []}, 'nothing to split');

// New apps go to the end; known ones get their current name and icon.
eq(remember([['b', 'B', ''], ['a', 'A', '']], [{id: 'a', name: 'A2', icon: 'i'}, {id: 'c', name: 'C', icon: ''}]),
    [['b', 'B', ''], ['a', 'A2', 'i'], ['c', 'C', '']], 'remember');
const before = [['a', 'A', '']];
remember(before, [{id: 'a', name: 'Z', icon: ''}]);
eq(before, [['a', 'A', '']], 'remember leaves its input alone');

const apps = [['a', 'A', ''], ['b', 'B', ''], ['c', 'C', '']];
eq(move(apps, 'a', 2).map(([id]) => id), ['b', 'c', 'a'], 'drop on the last row');
eq(move(apps, 'c', 0).map(([id]) => id), ['c', 'a', 'b'], 'drop on the first row');
eq(move(apps, 'b', 0).map(([id]) => id), ['b', 'a', 'c'], 'move up');
eq(move(apps, 'zzz', 0), apps, 'unknown id changes nothing');

// Drops: a, b, c on the right; h hidden.
const all = [['a', 'A', ''], ['h', 'H', ''], ['b', 'B', ''], ['c', 'C', '']];
const sides = {h: 'hidden'};
const dropped = (dragged, target) => {
    const [out, places] = dropOn(all, sides, dragged, target);
    return [out.map(([id]) => id).join(''), places[dragged]];
};
eq(dropped('a', 'c'), ['hbca', 'right'], 'same section, downwards: takes the row\'s slot');
eq(dropped('c', 'a'), ['cahb', 'right'], 'same section, upwards: takes the row\'s slot');
eq(dropped('h', 'c'), ['abhc', 'right'], 'from another section, from above: just above the row');
eq(dropped('c', 'h'), ['achb', 'hidden'], 'from another section, from below: just above the row');
eq(dropped('a', 'h'), ['ahbc', 'hidden'], 'onto the row right below it');
eq(dropped('zzz', 'b')[0], 'ahbc', 'unknown app changes no order');

eq(roleName('PamacUpdateIndicator'), 'Pamac Update Indicator', 'camel case role');
eq(roleName('/org/gnome/Shell/Extensions/GSConnect/Device/drive-menu'), 'drive menu', 'path and dashes');
eq(roleName('/'), '/', 'nothing readable left');

print('order.test.js: all passed');
