// Ready-made palettes: PICO-8's to start drawing with, and others to change an image's colors to (from lospec.com).

import { fromHex } from './bitmap';

const hex = (list: string) => list.split(' ').map((c) => fromHex(`#${c}`));

export const PICO8 = hex('000000 1d2b53 7e2553 008751 ab5236 5f574f c2c3c7 fff1e8 ff004d ffa300 ffec27 00e436 29adff 83769c ff77a8 ffccaa');

export const PALETTES = {
	pico8: { name: 'PICO-8', colors: PICO8 },
	gameboy: { name: 'Game Boy', colors: hex('0f380f 306230 8bac0f 9bbc0f') },
	nes: { name: 'NES', colors: hex('000000 fcfcfc f8f8f8 bcbcbc 7c7c7c a4e4fc 3cbcfc 0078f8 0000fc b8b8f8 6888fc 0058f8 0000bc d8b8f8 9878f8 6844fc 4428bc f8b8f8 f878f8 d800cc 940084 f8a4c0 f85898 e40058 a80020 f0d0b0 f87858 f83800 a81000 fce0a8 fca044 e45c10 881400 f8d878 f8b800 ac7c00 503000 d8f878 b8f818 00b800 007800 b8f8b8 58d854 00a800 006800 b8f8d8 58f898 00a844 005800 00fcfc 00e8d8 008888 004058 f8d8f8 787878') },
	c64: { name: 'Commodore 64', colors: hex('000000 626262 898989 adadad ffffff 9f4e44 cb7e75 6d5412 a1683c c9d487 9ae29b 5cab5e 6abfc6 887ecb 50459b a057a3') },
	spectrum: { name: 'ZX Spectrum', colors: hex('000000 0000d8 0000ff d80000 ff0000 d800d8 ff00ff 00d800 00ff00 00d8d8 00ffff d8d800 ffff00 d8d8d8 ffffff') },
	cga: { name: 'CGA', colors: hex('000000 555555 aaaaaa ffffff 0000aa 5555ff 00aa00 55ff55 00aaaa 55ffff aa0000 ff5555 aa00aa ff55ff aa5500 ffff55') },
	sweetie16: { name: 'Sweetie 16', colors: hex('1a1c2c 5d275d b13e53 ef7d57 ffcd75 a7f070 38b764 257179 29366f 3b5dc9 41a6f6 73eff7 f4f4f4 94b0c2 566c86 333c57') },
	bubblegum16: { name: 'Bubblegum 16', colors: hex('16171a 7f0622 d62411 ff8426 ffd100 fafdff ff80a4 ff2674 94216a 430067 234975 68aed4 bfff3c 10d275 007899 002859') },
	db16: { name: 'DawnBringer 16', colors: hex('140c1c 442434 30346d 4e4a4e 854c30 346524 d04648 757161 597dce d27d2c 8595a1 6daa2c d2aa99 6dc2ca dad45e deeed6') },
	db32: { name: 'DawnBringer 32', colors: hex('000000 222034 45283c 663931 8f563b df7126 d9a066 eec39a fbf236 99e550 6abe30 37946e 4b692f 524b24 323c39 3f3f74 306082 5b6ee1 639bff 5fcde4 cbdbfc ffffff 9badb7 847e87 696a6a 595652 76428a ac3232 d95763 d77bba 8f974a 8a6f30') },
	endesga32: { name: 'Endesga 32', colors: hex('be4a2f d77643 ead4aa e4a672 b86f50 733e39 3e2731 a22633 e43b44 f77622 feae34 fee761 63c74d 3e8948 265c42 193c3e 124e89 0099db 2ce8f5 ffffff c0cbdc 8b9bb4 5a6988 3a4466 262b44 181425 ff0044 68386c b55088 f6757a e8b796 c28569') },
	slso8: { name: 'SLSO8', colors: hex('0d2b45 203c56 544e68 8d697a d08159 ffaa5e ffd4a3 ffecd6') },
	nyx8: { name: 'Nyx8', colors: hex('08141e 0f2a3f 20394f f6d6bd c3a38a 997577 816271 4e495f') },
	ammo8: { name: 'Ammo-8', colors: hex('040c06 112318 1e3a29 305d42 4d8061 89a257 bedc7f eeffcc') },
	oil6: { name: 'Oil 6', colors: hex('fbf5ef f2d3ab c69fa5 8b6d9c 494d7e 272744') },
	twilight5: { name: 'Twilight 5', colors: hex('fbbbad ee8695 4a7a96 333f58 292831') },
	icecream: { name: 'Ice Cream', colors: hex('7c3f58 eb6b6f f9a875 fff6d3') },
	gray: { name: 'Gray', colors: hex('000000 555555 aaaaaa ffffff') },
	mono: { name: '1-bit', colors: hex('000000 ffffff') },
} as const;

export type PaletteKey = keyof typeof PALETTES;

/** how they're listed */
export const PALETTE_GROUPS: [label: string, keys: PaletteKey[]][] = [
	['Consoles and computers', ['pico8', 'gameboy', 'nes', 'c64', 'spectrum', 'cga']],
	['Pixel art', ['sweetie16', 'bubblegum16', 'db16', 'db32', 'endesga32']],
	['Few colors', ['slso8', 'nyx8', 'ammo8', 'oil6', 'twilight5', 'icecream', 'gray', 'mono']],
];
