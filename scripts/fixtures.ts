// Record sprites for the Solidity tests: encoded bytes, and the pixels they must decode to. `bun run fixtures`

import { type Sprite, encode } from '../src/lib/codec';
import { compact, type RGB } from '../src/lib/quantize';

let seed = 1;
const random = (n: number) => {
	seed = (seed * 48271) % 2147483647;
	return seed % n;
};

/** noise, stripes, or a blob: worst case, easy, and typical */
export function sample(kind: 'noise' | 'stripes' | 'blob', size: number, colors: number, clear: boolean): Sprite {
	const palette: (RGB | null)[] = Array.from({ length: colors }, () => [random(256), random(256), random(256)]);
	if (clear) palette[0] = null;
	const pixels = Array.from({ length: size * size }, (_, i) => {
		const x = i % size;
		const y = Math.floor(i / size);
		if (kind === 'noise') return random(colors);
		if (kind === 'stripes') return (x + y) % colors;
		const r = Math.hypot(x - size / 2 + 0.5, y - size / 2 + 0.5) / (size / 2);
		return r > 0.9 ? 0 : Math.min(colors - 1, Math.floor((1 - r) * colors) + random(2));
	});
	return compact({ size, palette, pixels });
}

if (import.meta.main) {
	const hex = (bytes: Iterable<number>) => `0x${Buffer.from([...bytes]).toString('hex')}`;
	const sprites: [string, Sprite][] = [];
	for (const size of [1, 2, 7, 16, 27, 32, 64])
		for (const colors of [1, 2, 5, 16, 64])
			for (const kind of ['noise', 'stripes', 'blob'] as const)
				for (const clear of [false, true]) sprites.push([`${kind} ${size} ${colors}${clear ? ' clear' : ''}`, sample(kind, size, colors, clear)]);
	await Bun.write(
		'test/fixtures/sprites.json',
		JSON.stringify(
			{ count: sprites.length, names: sprites.map(([n]) => n), data: sprites.map(([, s]) => hex(encode(s))), pixels: sprites.map(([, s]) => hex(s.pixels)) },
			null,
			'\t',
		),
	);
	console.log(`${sprites.length} sprites`);
}
