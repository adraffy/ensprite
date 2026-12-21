import { expect, test } from 'bun:test';
import { sample } from '../scripts/fixtures';
import { decode, encode, encodedLength } from '../src/lib/codec';

test('every sprite survives encode and decode', () => {
	for (const size of [1, 3, 16, 33, 64])
		for (const colors of [1, 2, 3, 17, 64])
			for (const kind of ['noise', 'stripes', 'blob'] as const)
				for (const clear of [false, true]) {
					const sprite = sample(kind, size, colors, clear);
					const data = encode(sprite);
					expect(decode(data)).toEqual(sprite);
					expect(Math.abs(encodedLength(sprite) - data.length)).toBeLessThanOrEqual(1);
				}
});

test('any bytes with a valid header decode', () => {
	for (let i = 0; i < 200; i++) {
		const data = crypto.getRandomValues(new Uint8Array(40));
		data[0] = (data[0] & 0x80) | (i % 64);
		data[1] = 1 + (i % 12);
		const { size, palette, pixels } = decode(data);
		expect(pixels.length).toBe(size * size);
		expect(pixels.every((p) => p >= 0 && p < palette.length)).toBe(true);
	}
});

test('refuses what the contract refuses', () => {
	for (const bad of [[], [0], [0, 0], [64, 1, 0, 0, 0], [0, 65], [0x80, 64, ...Array(192).fill(0)], [0, 2, 1, 2, 3, 4, 5]])
		expect(() => decode(Uint8Array.from(bad))).toThrow('Not a sprite');
	expect(() => encode({ size: 65, palette: [null], pixels: [] })).toThrow();
	expect(() => encode({ size: 1, palette: [[0, 0, 0], null], pixels: [0] })).toThrow();
});

test('a blank sprite is just its header', () => {
	expect(encode({ size: 64, palette: [null], pixels: Array(4096).fill(0) }).length).toBeLessThanOrEqual(6);
});
