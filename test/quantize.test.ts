import { expect, test } from 'bun:test';
import { toHex, fromRGB } from '../src/lib/bitmap';
import { encode, MAX_COLORS } from '../src/lib/codec';
import { PALETTE_GROUPS, type PaletteKey, PALETTES } from '../src/lib/palettes';
import { type Dither, quantize, type QuantizeOptions, type RGB, toLab } from '../src/lib/quantize';

const OPTIONS: QuantizeOptions = { colors: 16, dither: 'none', strength: 1, alphaCutoff: 128 };

/** `size` × `size` pixels from a function */
const image = (size: number, at: (x: number, y: number) => number[]) =>
	Array.from({ length: size * size }, (_, i) => at(i % size, Math.floor(i / size))).flat();

test('black and white dithering keeps the lightness, of colors too', () => {
	const off: string[] = [];
	for (const dither of ['floyd', 'bayer'] as Dither[]) {
		for (const color of [[60, 60, 60], [128, 128, 128], [200, 200, 200], [245, 130, 150], [40, 90, 220]] as RGB[]) {
			const palette: RGB[] = [[0, 0, 0], [255, 255, 255]];
			const sprite = quantize(image(32, () => [...color, 255]), 32, { ...OPTIONS, dither, palette });
			const white = sprite.palette.findIndex((c) => c?.[0] === 255);
			const share = sprite.pixels.filter((p) => p === white).length / 1024;
			if (Math.abs(share - toLab(...color)[0]) > 0.08) off.push(`${dither} ${toHex(fromRGB(color))}: ${share}, not ${toLab(...color)[0].toFixed(2)}`);
		}
	}
	expect(off).toEqual([]);
});

test('few colors stay exact', () => {
	const rgba = image(8, (x, y) => [x * 30, y * 30, 7, 255]);
	const { palette, pixels } = quantize(rgba, 8, { ...OPTIONS, colors: 64 });
	expect(pixels.flatMap((p) => [...palette[p]!, 255])).toEqual(rgba);
});

test('never more than can be stored, with transparency', () => {
	const rgba = image(32, (x, y) => [x * 8, y * 8, (x * y) & 255, x + y < 5 ? 0 : 255]);
	const sprite = quantize(rgba, 32, { ...OPTIONS, colors: 64 });
	expect(sprite.palette[0]).toBeNull();
	expect(sprite.palette.length).toBeLessThanOrEqual(MAX_COLORS);
	encode(sprite);
});

test('some of a set palette: only its colors, the ones that matter', () => {
	// red, a bit of blue, and shades of green
	const rgba = image(16, (x, y) => (y < 8 ? [250, 5, 5, 255] : y < 10 ? [5, 5, 250, 255] : [0, 120 + x * 8, 0, 255]));
	const palette: RGB[] = [[255, 0, 0], [0, 0, 255], [0, 128, 0], [0, 160, 0], [0, 192, 0], [0, 224, 0], [255, 255, 255]];
	const at = (colors: number) => quantize(rgba, 16, { ...OPTIONS, colors, palette }).palette.map((c) => c!.join());
	expect(at(7)).toHaveLength(6);
	const three = at(3);
	expect(three).toHaveLength(3);
	for (const c of three) expect(palette.map(String)).toContain(c);
	expect(three).toContain('255,0,0');
	expect(three).toContain('0,0,255');
});

test('palettes: listed once, and small enough to store with transparency', () => {
	expect(PALETTE_GROUPS.flatMap(([, keys]) => keys).sort()).toEqual((Object.keys(PALETTES) as PaletteKey[]).sort());
	for (const { name, colors } of Object.values(PALETTES)) {
		expect([name, new Set(colors).size]).toEqual([name, colors.length]);
		expect(colors.length).toBeLessThan(MAX_COLORS);
		expect(colors.every((c) => c >= 0 && c <= 0xffffff)).toBe(true);
	}
});
