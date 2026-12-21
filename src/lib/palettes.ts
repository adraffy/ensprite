// Ready-made palettes: PICO-8's to start drawing with, and fixed ones for imports.

import { fromHex } from './bitmap';

const hex = (list: string) => list.split(' ').map((c) => fromHex(`#${c}`));

export const PICO8 = hex('000000 1d2b53 7e2553 008751 ab5236 5f574f c2c3c7 fff1e8 ff004d ffa300 ffec27 00e436 29adff 83769c ff77a8 ffccaa');

export const PALETTES = {
	pico8: { name: 'PICO-8', colors: PICO8 },
	gameboy: { name: 'Game Boy', colors: hex('0f380f 306230 8bac0f 9bbc0f') },
	mono: { name: '1-bit', colors: hex('000000 ffffff') },
	gray: { name: 'Gray', colors: hex('000000 555555 aaaaaa ffffff') },
} as const;
