import { expect, test } from 'bun:test';
import { type Art, arrange, CELL, draw, lookOf, randomFrom, shuffle, unique } from '../scripts/grid';
import { type Bitmap, blank, CLEAR, scale } from '../src/lib/bitmap';

let ids = 0;
const art = (bitmap: Bitmap): Art => ({ id: ++ids, bitmap, look: lookOf(bitmap) });
/** `ink` where `inside`, on `paper` */
const shape = (inside: (x: number, y: number) => boolean, ink: number, paper: number, size = 16): Bitmap => ({
	size,
	pixels: Array.from({ length: size * size }, (_, i) => (inside((i % size) / size, Math.floor(i / size) / size) ? ink : paper)),
});
const SHAPES = [
	(x: number, y: number) => x < 0.5 && y < 0.5,
	(x: number, y: number) => x >= 0.5 && y >= 0.5,
	(_: number, y: number) => y >= 0.25 && y < 0.5,
	(x: number) => x >= 0.75,
];
const INKS = [0xe02020, 0x20a040, 0x2040e0, 0xe0c020, 0xa020c0, 0x20c0c0, 0x101010, 0xff80c0, 0x805020];

test('look-alikes are dropped, the first one is kept', () => {
	const first = shape(SHAPES[0], 0xe02020, 0xffffff);
	const large = scale(first, 64);
	const speck = { ...large, pixels: large.pixels.with(200, 0) };
	const tint = shape(SHAPES[0], 0xe02424, 0xffffff);
	const recolored = shape(SHAPES[0], 0x2040e0, 0xffffff);
	const moved = shape(SHAPES[1], 0xe02020, 0xffffff);
	const arts = [first, first, large, speck, recolored, tint, moved].map(art);
	expect(unique(arts).map(({ id }) => id)).toEqual([0, 4, 6].map((i) => arts[i].id));
});

test('neighbors differ', () => {
	const columns = 6;
	const arts = SHAPES.flatMap((s, kind) => INKS.map((ink) => ({ ...art(shape(s, ink, 0xf0f0f0)), kind })));
	const shuffled = shuffle(arts, randomFrom(1));
	const out = arrange(shuffled, columns, randomFrom(2));
	const byId = (a: Art, b: Art) => a.id - b.id;
	expect(out.toSorted(byId).map(({ id }) => id)).toEqual(arts.map(({ id }) => id));
	/** pairs side by side with the same shape */
	const twins = (grid: typeof arts) => grid.filter(({ kind }, i) => (i % columns && grid[i - 1].kind === kind) || grid[i - columns]?.kind === kind).length;
	expect(twins(shuffled)).toBeGreaterThan(5);
	expect(twins(out)).toBeLessThan(2);
	// the seed decides
	expect(arrange(shuffle(arts, randomFrom(1)), columns, randomFrom(2)).map(({ id }) => id)).toEqual(out.map(({ id }) => id));
	expect(shuffle(arts, randomFrom(3)).map(({ id }) => id)).not.toEqual(shuffled.map(({ id }) => id));
});

test('drawn to fill the cells', () => {
	const at = ({ width, rgba }: ReturnType<typeof draw>, x: number, y: number) => rgba.readUInt32BE((y * width + x) * 4).toString(16).padStart(8, '0');
	for (const upscale of [1, 3])
		for (const size of [1, 7, 24, 64]) {
			const pixels = Array.from({ length: size * size }, (_, i) => (i % 5 ? i * 977 : CLEAR));
			const image = draw([{ bitmap: blank(8, 0xff0000) }, { bitmap: { size, pixels } }], 2, 2, upscale);
			const cell = CELL * upscale;
			expect([image.width, image.height, image.rgba.length]).toEqual([cell * 2, cell * 2, cell * cell * 16]);
			for (let i = 0; i < 500; i++) {
				const [x, y] = [(i * 31) % cell, (i * 17) % cell];
				const c = pixels[Math.floor((y * size) / cell) * size + Math.floor((x * size) / cell)];
				expect(at(image, cell + x, y)).toBe(c === CLEAR ? '00000000' : `${c.toString(16).padStart(6, '0')}ff`);
				expect(at(image, x, y)).toBe('ff0000ff');
				expect(at(image, x, cell + y)).toBe('00000000');
			}
		}
	const image = draw([{ bitmap: blank(8) }], 2, 1, 1, 0x123456);
	expect([at(image, 0, 0), at(image, 100, 60)]).toEqual(['123456ff', '123456ff']);
});
