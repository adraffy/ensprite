// The image being edited: a color per pixel, any number of them. It becomes a Sprite (a palette and indexes) to be stored.

import { MAX_COLORS, type Sprite } from './codec';
import { compact, type RGB } from './quantize';

/** a transparent pixel */
export const CLEAR = -1;

/** the sizes offered (any up to MAX_SIZE works) */
export const SIZES = [8, 16, 24, 32, 48, 64];

/** `pixels` are 0xRRGGBB, or CLEAR */
export type Bitmap = { size: number; pixels: number[] };

export const blank = (size: number, color = CLEAR): Bitmap => ({ size, pixels: Array(size * size).fill(color) });

export const toRGB = (c: number): RGB => [c >> 16, (c >> 8) & 255, c & 255];
export const fromRGB = ([r, g, b]: RGB) => (r << 16) | (g << 8) | b;
export const toHex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
export const fromHex = (hex: string) => Number.parseInt(hex.slice(1), 16);

/** the colors used (CLEAR too), most used first */
export function colorsOf({ pixels }: Bitmap): number[] {
	const uses = new Map<number, number>();
	for (const p of pixels) uses.set(p, (uses.get(p) ?? 0) + 1);
	return [...uses.keys()].sort((a, b) => uses.get(b)! - uses.get(a)! || a - b);
}

/** the colors used, but for CLEAR */
export const inksOf = (b: Bitmap) => colorsOf(b).filter((c) => c !== CLEAR);

/** undefined: too many colors */
export function toSprite(bitmap: Bitmap): Sprite | undefined {
	const colors = colorsOf(bitmap);
	if (colors.length > MAX_COLORS) return;
	const index = new Map(colors.map((c, i) => [c, i]));
	return compact({
		size: bitmap.size,
		palette: colors.map((c) => (c === CLEAR ? null : toRGB(c))),
		pixels: bitmap.pixels.map((c) => index.get(c)!),
	});
}

export function fromSprite({ size, palette, pixels }: Sprite): Bitmap {
	const colors = palette.map((c) => (c ? fromRGB(c) : CLEAR));
	return { size, pixels: pixels.map((p) => colors[p]) };
}

export function toRGBA({ size, pixels }: Bitmap): Uint8ClampedArray<ArrayBuffer> {
	const out = new Uint8ClampedArray(size * size * 4);
	pixels.forEach((c, i) => {
		if (c !== CLEAR) out.set([c >> 16, (c >> 8) & 255, c & 255, 255], i * 4);
	});
	return out;
}

/** each pixel of a `size` bitmap from a place in another (outside of it: transparent) */
function remap(from: Bitmap, size: number, place: (x: number, y: number) => [x: number, y: number]): Bitmap {
	const pixels: number[] = [];
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			const [X, Y] = place(x, y);
			pixels.push(X < 0 || Y < 0 || X >= from.size || Y >= from.size ? CLEAR : from.pixels[Y * from.size + X]);
		}
	}
	return { size, pixels };
}

/** stretch or shrink the image, keeping its colors */
export const scale = (b: Bitmap, size: number) =>
	remap(b, size, (x, y) => [Math.floor(((x + 0.5) * b.size) / size), Math.floor(((y + 0.5) * b.size) / size)]);

/** what's around the art: the corners' color if they agree (they mostly do), else transparent */
export function backdrop(size: { width: number; height: number }, at: (x: number, y: number) => number): number {
	const corner = at(0, 0);
	const same = [at(size.width - 1, 0), at(0, size.height - 1), at(size.width - 1, size.height - 1)].every((c) => c === corner);
	return same ? corner : CLEAR;
}

/** the smallest rectangle with everything `isArt` says is; undefined: nothing is */
export function findArt(width: number, height: number, isArt: (x: number, y: number) => boolean) {
	let [x0, y0, x1, y1] = [width, height, -1, -1];
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			if (!isArt(x, y)) continue;
			x0 = Math.min(x0, x);
			x1 = Math.max(x1, x);
			y0 = Math.min(y0, y);
			y1 = Math.max(y1, y);
		}
	}
	return x1 < 0 ? undefined : { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

/** crop the canvas to the art, in the middle of it */
export function trim(b: Bitmap): Bitmap {
	const at = (x: number, y: number) => b.pixels[y * b.size + x];
	const around = backdrop({ width: b.size, height: b.size }, at);
	const art = findArt(b.size, b.size, (x, y) => at(x, y) !== around);
	if (!art) return b;
	const size = Math.max(art.width, art.height);
	const dx = Math.floor((size - art.width) / 2);
	const dy = Math.floor((size - art.height) / 2);
	const pixels: number[] = [];
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			const [X, Y] = [x - dx, y - dy];
			pixels.push(X < 0 || Y < 0 || X >= art.width || Y >= art.height ? around : at(X + art.x, Y + art.y));
		}
	}
	return { size, pixels };
}

/** grow or crop the canvas around its middle */
export function resizeCanvas(b: Bitmap, size: number) {
	const d = Math.floor((size - b.size) / 2);
	return remap(b, size, (x, y) => [x - d, y - d]);
}

export const flipX = (b: Bitmap) => remap(b, b.size, (x, y) => [b.size - 1 - x, y]);
export const flipY = (b: Bitmap) => remap(b, b.size, (x, y) => [x, b.size - 1 - y]);
/** a quarter turn clockwise */
export const rotate = (b: Bitmap) => remap(b, b.size, (x, y) => [y, b.size - 1 - x]);
/** move the image, wrapping around */
export const shift = (b: Bitmap, dx: number, dy: number) =>
	remap(b, b.size, (x, y) => [(x - dx + b.size) % b.size, (y - dy + b.size) % b.size]);

export const recolor = (b: Bitmap, from: number, to: number): Bitmap => ({ ...b, pixels: b.pixels.map((c) => (c === from ? to : c)) });

export const same = (a: Bitmap, b: Bitmap) => a === b || (a.size === b.size && a.pixels.every((c, i) => c === b.pixels[i]));

/** color a line of pixels (a fast stroke skips some between two events) */
export function line(b: Bitmap, x0: number, y0: number, x1: number, y1: number, color: number): Bitmap {
	const pixels = b.pixels.slice();
	const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
	for (let i = 0; i <= steps; i++) {
		const x = Math.round(x0 + ((x1 - x0) * i) / steps);
		const y = Math.round(y0 + ((y1 - y0) * i) / steps);
		if (x >= 0 && y >= 0 && x < b.size && y < b.size) pixels[y * b.size + x] = color;
	}
	return { ...b, pixels };
}

/** color the connected area of one color at (x, y) */
export function fill(b: Bitmap, x: number, y: number, color: number): Bitmap {
	const from = b.pixels[y * b.size + x];
	if (from === color) return b;
	const pixels = b.pixels.slice();
	const queue = [[x, y]];
	while (queue.length) {
		const [X, Y] = queue.pop()!;
		if (X < 0 || Y < 0 || X >= b.size || Y >= b.size || pixels[Y * b.size + X] !== from) continue;
		pixels[Y * b.size + X] = color;
		queue.push([X + 1, Y], [X - 1, Y], [X, Y + 1], [X, Y - 1]);
	}
	return { ...b, pixels };
}

/** pixel by pixel: palettes can be in another order */
export function sameDrawing(a: Sprite, b: Sprite): boolean {
	const other = fromSprite(b).pixels;
	return a.size === b.size && fromSprite(a).pixels.every((c, i) => c === other[i]);
}
