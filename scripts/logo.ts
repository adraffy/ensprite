// The logo, a sprite like any other (ENS blue): writes public/favicon.svg. `bun scripts/logo.ts`

import { toSprite } from '../src/lib/bitmap';
import { toSVG } from '../src/lib/svg';

const ART = `
....bb....bb....
....bb....bb....
......b..b......
...bbbbbbbbbb...
..bbbbbbbbbbbb..
..bblwbbbblwbb..
.bbbwwbbbbwwbbb.
.bbbwwbbbbwwbbb.
.bbbbbbbbbbbbbb.
.bbpbbbbbbbbpbb.
..bbbbwwwwbbbb..
..dbbbbwwbbbbd..
...ddbbbbbbdd...
....ddd..ddd....
....dd....dd....
................`;
const COLORS: Record<string, number> = { '.': -1, b: 0x3889ff, d: 0x1f5fd0, w: 0xffffff, l: 0x0a2a66, p: 0xff8fc7 };
const rows = ART.trim().split('\n');
await Bun.write('public/favicon.svg', toSVG(toSprite({ size: rows.length, pixels: rows.flatMap((r) => [...r].map((c) => COLORS[c])) })!));
