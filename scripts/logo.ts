// The logo, a sprite like any other: a wisp in the colors of ENS's name cards. Writes public/favicon.svg. `bun scripts/logo.ts`

import { toSprite } from '../src/lib/bitmap';
import { toSVG } from '../src/lib/svg';

/** `*` is the flame, in the gradient */
const ART = `
.........*......
........**......
.......***..*...
...*..****.**...
...**.*******...
...***********..
..************..
..****llll****..
.***llllllll***.
.**llnllllnll**.
.**llnllllnll**.
.**lpllnnllpl**.
.***llllllll***.
..****llll****..
...**********...
.....******.....`;
const COLORS: Record<string, number> = { '.': -1, l: 0xd6e9ff, n: 0x0a2a66, p: 0xff8fc7 };
/** #44bcf0, #628bf3 and #a099ff in ens-metadata-service, and halfway between them */
const GRADIENT = [0x44bcf0, 0x53a4f2, 0x628bf3, 0x8192f9, 0xa099ff];
/** down, and a little to the right */
const flame = (x: number, y: number) => GRADIENT[Math.min(GRADIENT.length - 1, Math.floor((x * 0.35 + y) / 4))];

const rows = ART.trim().split('\n');
const pixels = rows.flatMap((r, y) => [...r].map((c, x) => (c === '*' ? flame(x, y) : COLORS[c])));
await Bun.write('public/favicon.svg', toSVG(toSprite({ size: rows.length, pixels })!));
