// Run with: gjs -m tests/order.test.js
import {arrange, move, remember, roleName} from '../extension/tray-order@breno5g/order.js';

const eq = (actual, expected, what) => {
    if (JSON.stringify(actual) !== JSON.stringify(expected))
        throw new Error(`${what}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
};

// Tray icons follow the order; other indicators (lowercase here) keep their places.
const idOf = c => c === c.toLowerCase() ? null : c;
eq(arrange(['A', 'x', 'B', 'C'], idOf, ['C', 'B', 'A']), ['C', 'x', 'B', 'A'], 'non-tray child keeps its slot');
eq(arrange(['menu', 'A', 'B', 'quick'], idOf, ['B', 'A']), ['menu', 'B', 'A', 'quick'], 'contiguous icons');
eq(arrange(['N', 'A', 'M'], idOf, ['A']), ['A', 'N', 'M'], 'unknown icons go last, in arrival order');
eq(arrange(['A', 'A'], idOf, ['A']), ['A', 'A'], 'two icons with one id');
eq(arrange([], idOf, ['A']), [], 'empty box');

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

eq(roleName('PamacUpdateIndicator'), 'Pamac Update Indicator', 'camel case role');
eq(roleName('/org/gnome/Shell/Extensions/GSConnect/Device/drive-menu'), 'drive menu', 'path and dashes');
eq(roleName('/'), '/', 'nothing readable left');

print('order.test.js: all passed');
