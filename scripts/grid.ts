// Draws the indexed sprites as one image: shuffled, each drawing once, and neighbors as different as can be.
// `bun run grid <columns>[x<rows>] [upscale] [file.png|file.jpg] [--seed n] [--background '#rrggbb'] [--flat] [--chain name]`

import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { type Bitmap, CLEAR, fromHex, fromSprite, toRGB } from '../src/lib/bitmap';
import { decode, MAX_SIZE } from '../src/lib/codec';
import { findChain } from '../src/lib/nft';
import { toLab } from '../src/lib/quantize';
import { DB, openDB } from './indexer';
import { rgbaToPNG } from './png';

const USAGE = "bun run grid <columns>[x<rows>] [upscale] [file.png|file.jpg] [--seed n] [--background '#rrggbb'] [--flat] [--chain name]";

/** a cell, before upscaling: every sprite fills it, whatever its size */
export const CELL = MAX_SIZE;
/** the most Bun's encoder takes */
const MAX_PIXELS = 0x3fff ** 2;
/** drawings closer than this (in OKLab, 0 to 1) look the same: a stray pixel, or a slightly other tint */
const ALIKE = 0.04;

/** what a drawing looks like from afar, to compare it */
type Look = {
	/** the color of it all, of 8 × 8 parts and of 16 × 16 parts */
	mean: Float32Array;
	coarse: Float32Array;
	fine: Float32Array;
	/** how much each of the 8 × 8 parts stands out from the rest, whatever its color; of length 1 */
	shape: Float32Array;
};

export type Art = { id: number; bitmap: Bitmap; look: Look };

/** the average colors of each of `parts` × `parts` parts of an image of `size` × `size` */
function shrink(colors: Float32Array, size: number, parts: number): Float32Array {
	const out = new Float32Array(parts * parts * 3);
	const side = size / parts;
	for (let i = 0; i < size * size; i++) {
		const part = Math.floor(Math.floor(i / size) / side) * parts + Math.floor((i % size) / side);
		for (let k = 0; k < 3; k++) out[part * 3 + k] += colors[i * 3 + k] / side ** 2;
	}
	return out;
}

/** transparent is grey, whatever the grid's background, so that a seed makes the same grid on any */
export function lookOf({ size, pixels }: Bitmap): Look {
	const labs = new Map([...new Set(pixels)].map((c) => [c, toLab(...toRGB(c === CLEAR ? 0x808080 : c))]));
	const colors = new Float32Array(CELL * CELL * 3);
	for (let i = 0; i < CELL * CELL; i++) {
		const [L, a, b] = labs.get(pixels[Math.floor((Math.floor(i / CELL) * size) / CELL) * size + Math.floor(((i % CELL) * size) / CELL)])!;
		colors[i * 3] = L;
		colors[i * 3 + 1] = a;
		colors[i * 3 + 2] = b;
	}
	const fine = shrink(colors, CELL, 16);
	const coarse = shrink(fine, 16, 8);
	const mean = shrink(coarse, 8, 1);
	const shape = Float32Array.from({ length: 64 }, (_, i) => Math.hypot(...mean.map((v, k) => coarse[i * 3 + k] - v)));
	const average = shape.reduce((a, v) => a + v) / shape.length;
	// (a flat color has no shape)
	const length = Math.hypot(...shape.map((v) => v - average)) || 1;
	return { mean, coarse, fine, shape: shape.map((v) => (v - average) / length) };
}

/** the mean of the squared distances between their parts, or Infinity once it's over `limit` */
function difference(a: Float32Array, b: Float32Array, limit = Infinity): number {
	const parts = a.length / 3;
	let sum = 0;
	for (let i = 0; i < a.length; i++) {
		sum += (a[i] - b[i]) ** 2;
		if (sum > limit * parts) return Infinity;
	}
	return sum / parts;
}

/** (the smaller ones never differ more, and they rule out most) */
const isAlike = (a: Look, b: Look) => (['mean', 'coarse', 'fine'] as const).every((k) => difference(a[k], b[k], ALIKE ** 2) <= ALIKE ** 2);

/** 0 to 3: how bad it is to have them next to each other, for their colors and (more) for their shape */
function likeness(a: Look, b: Look): number {
	let shape = 0;
	for (let i = 0; i < a.shape.length; i++) shape += a.shape[i] * b.shape[i];
	return 1 / (1 + difference(a.coarse, b.coarse) / 0.1 ** 2) + 2 * Math.max(0, shape) ** 2;
}

/** without those that look like an earlier one */
export function unique<T extends Pick<Art, 'look'>>(arts: T[]): T[] {
	const kept: T[] = [];
	for (const art of arts) if (!kept.some(({ look }) => isAlike(look, art.look))) kept.push(art);
	return kept;
}

/** the same numbers from 0 up to 1 for the same seed (mulberry32) */
export function randomFrom(seed: number): () => number {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
	};
}

export function shuffle<T>(items: T[], random: () => number): T[] {
	const out = [...items];
	for (let i = out.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[out[i], out[j]] = [out[j], out[i]];
	}
	return out;
}

/** in rows of `columns`: swaps pairs for as long as it makes neighbors less alike */
export function arrange<T extends Pick<Art, 'look'>>(arts: T[], columns: number, random: () => number): T[] {
	const out = [...arts];
	/** how alike `art` is to the neighbors of `cell`, corners counting half */
	const clash = (art: T, cell: number) => {
		const x = cell % columns;
		let sum = 0;
		for (let dy = -1; dy <= 1; dy++) {
			for (let dx = -1; dx <= 1; dx++) {
				const other = out[cell + dy * columns + dx];
				if ((dx || dy) && x + dx >= 0 && x + dx < columns && other) sum += likeness(art.look, other.look) * (dx && dy ? 0.5 : 1);
			}
		}
		return sum;
	};
	// enough for a small grid to settle, and a few seconds for thousands
	const tries = Math.min(out.length * 200, 200_000);
	for (let n = 0; n < tries; n++) {
		const a = n % out.length;
		const b = Math.floor(random() * out.length);
		// (neighbors would count each other)
		if (Math.abs(Math.floor(a / columns) - Math.floor(b / columns)) <= 1 && Math.abs((a % columns) - (b % columns)) <= 1) continue;
		if (clash(out[b], a) + clash(out[a], b) < clash(out[a], a) + clash(out[b], b)) [out[a], out[b]] = [out[b], out[a]];
	}
	return out;
}

/** RGBA, `CELL * upscale` pixels per cell */
export function draw(arts: Pick<Art, 'bitmap'>[], columns: number, rows: number, upscale: number, background = CLEAR) {
	const cell = CELL * upscale;
	const [width, height] = [columns * cell, rows * cell];
	const pixels = new Uint32Array(width * height);
	const rgba = new DataView(new ArrayBuffer(4));
	/** as the 4 bytes R, G, B, A in a row */
	const word = (c: number) => {
		rgba.setUint32(0, c === CLEAR ? 0 : c * 256 + 255);
		return new Uint32Array(rgba.buffer)[0];
	};
	pixels.fill(word(background));
	for (const [i, { bitmap }] of arts.slice(0, columns * rows).entries()) {
		const { size } = bitmap;
		const words = bitmap.pixels.map((c) => word(c === CLEAR ? background : c));
		const start = Math.floor(i / columns) * cell * width + (i % columns) * cell;
		// where each of its pixels starts: they're all as wide if `size` divides `cell`, else within one of each other
		const edges = Array.from({ length: size + 1 }, (_, n) => Math.ceil((n * cell) / size));
		for (let y = 0; y < size; y++) {
			const row = start + edges[y] * width;
			for (let x = 0; x < size; x++) pixels.fill(words[y * size + x], row + edges[x], row + edges[x + 1]);
			for (let n = edges[y] + 1; n < edges[y + 1]; n++) pixels.copyWithin(start + n * width, row, row + cell);
		}
	}
	return { width, height, rgba: Buffer.from(pixels.buffer) };
}

if (import.meta.main) {
	const { values, positionals } = parseArgs({
		args: process.argv.slice(2),
		allowPositionals: true,
		options: { seed: { type: 'string' }, background: { type: 'string' }, flat: { type: 'boolean' }, chain: { type: 'string' } },
	});
	const [grid = '', ...rest] = positionals;
	// (just one number: a square)
	const [, columns, rows = columns] = /^(\d+)(?:x(\d+))?$/.exec(grid)?.map((n) => (n ? Number(n) : undefined)) ?? [];
	const upscale = /^\d+$/.test(rest[0]) ? Number(rest.shift()) : 1;
	const [file = 'images/grid.png', extra] = rest;
	const seed = values.seed === undefined ? Math.floor(Math.random() * 1e6) : Number(values.seed);
	const jpg = /\.jpe?g$/i.test(file);
	if (!columns || !rows || !upscale || extra || !Number.isInteger(seed) || !(jpg || /\.png$/i.test(file)) || !/^(#[0-9a-f]{6})?$/i.test(values.background ?? '')) {
		console.error(USAGE);
		process.exit(1);
	}
	const [width, height] = [columns, rows].map((n) => n * CELL * upscale);
	if (width * height > MAX_PIXELS) throw new Error(`${width} × ${height} is too large: at most ${MAX_PIXELS.toLocaleString('en')} pixels`);
	// JPGs have no transparency
	const background = values.background ? fromHex(values.background) : jpg ? 0xffffff : undefined;

	const chain = findChain(values.chain ?? 'ethereum');
	const db = openDB();
	const found = db.query<{ id: number; data: Uint8Array }, [number]>('SELECT MIN(id) id, data FROM sprites WHERE chain = ? GROUP BY png ORDER BY 1').all(chain.id);
	const { total } = db.query<{ total: number }, [number]>('SELECT COUNT(*) total FROM sprites WHERE chain = ?').get(chain.id)!;
	db.close();
	if (!total) throw new Error(`${DB} has no sprites on ${chain.name}: bun run index ${chain.name.toLowerCase()}`);

	const all = found.map(({ id, data }): Art => {
		const bitmap = fromSprite(decode(data));
		return { id, bitmap, look: lookOf(bitmap) };
	});
	// a square of one color, or nothing at all
	const drawn = values.flat ? all : all.filter(({ bitmap }) => bitmap.pixels.some((c) => c !== bitmap.pixels[0]));
	const arts = unique(drawn);
	const random = randomFrom(seed);
	const picked = arrange(shuffle(arts, random).slice(0, columns * rows), columns, random);
	const image = draw(picked, columns, rows, upscale, background);
	const png = rgbaToPNG(image.width, image.height, image.rgba);
	mkdirSync(dirname(file), { recursive: true });
	if (jpg) await new Bun.Image(png).jpeg({ quality: 95 }).write(file);
	else await Bun.write(file, png);

	console.log(`${total} sprites on ${chain.name}: ${arts.length} without duplicates${values.flat ? '' : ' and plain squares'}`);
	const empty = columns * rows - picked.length;
	console.log(`${file}: ${picked.length} of them${empty ? ` (${empty} cells are empty)` : ''}, ${image.width} × ${image.height}, --seed ${seed}`);
}
