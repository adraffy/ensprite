import { expect, test } from 'bun:test';
import { type Bitmap, CLEAR, trim } from '../src/lib/bitmap';
import { type Source, trimSource } from '../src/lib/image';

const draw = (rows: string[], around: number): Bitmap => ({ size: rows.length, pixels: rows.flatMap((r) => [...r].map((c) => (c === '.' ? around : 0x112233))) });

const ART = ['......', '......', '...#..', '..##..', '...#..', '......'];

test('trim crops the drawing to its art, centered', () => {
	for (const around of [CLEAR, 0xffffff]) {
		expect(trim(draw(ART, around))).toEqual(draw(['.#.', '##.', '.#.'], around));
		// wider than tall: the rest is what's around it
		expect(trim(draw(['.....', '.###.', '.....', '.....', '.....'], around))).toEqual(draw(['...', '###', '...'], around));
	}
	const blank = draw(['..', '..'], CLEAR);
	expect(trim(blank)).toBe(blank);
	// art in a corner: only transparent is around it
	expect(trim(draw(['#..', '...', '...'], CLEAR))).toEqual(draw(['#'], CLEAR));
});

test('trim an image: transparent, or a flat color with noise', () => {
	const [width, height] = [40, 20];
	for (const around of [[0, 0, 0, 0], [250, 248, 252, 255]]) {
		const rgba = new Uint8ClampedArray(width * height * 4);
		for (let y = 0; y < height; y++) {
			for (let x = 0; x < width; x++) {
				const art = x >= 3 && x < 9 && y >= 5 && y < 15;
				rgba.set(art ? [200, 30, 40, 255] : around.map((v, i) => (i < 3 && v && x % 7 === 3 ? v - 4 : v)), (y * width + x) * 4);
			}
		}
		const source: Source = { name: 'x', width, height, rgba };
		const out = trimSource(source);
		expect([out.width, out.height]).toEqual([10, 10]);
		const red = Array.from({ length: 100 }, (_, i) => i).filter((i) => out.rgba[i * 4] === 200 && out.rgba[i * 4 + 1] === 30);
		expect(red.length).toBe(60);
		expect([Math.min(...red.map((i) => i % 10)), Math.max(...red.map((i) => i % 10))]).toEqual([2, 7]);
		expect([...out.rgba.slice(0, 4)]).toEqual(around);
	}
});
