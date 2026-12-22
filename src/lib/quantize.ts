// RGBA → a sprite (palette + indexes): palette reduction, dithering, transparency.

import { MAX_COLORS, type Sprite } from './codec';

export type RGB = [r: number, g: number, b: number];
export type Dither = 'none' | 'floyd' | 'atkinson' | 'bayer';

export type QuantizeOptions = {
	/** most colors to use, not counting transparent */
	colors: number;
	dither: Dither;
	/** 0..1 */
	strength: number;
	/** pixels with less alpha are transparent (0..255) */
	alphaCutoff: number;
	/** use only these colors */
	palette?: RGB[];
};

// --- OKLab: distances here match what the eye sees much better than RGB ---

type Lab = [L: number, a: number, b: number];

const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gamma = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const byte = (c: number) => Math.max(0, Math.min(255, Math.round(c * 255)));

export function toLab(r: number, g: number, b: number): Lab {
	const R = linear(Math.max(0, Math.min(255, r)) / 255);
	const G = linear(Math.max(0, Math.min(255, g)) / 255);
	const B = linear(Math.max(0, Math.min(255, b)) / 255);
	const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
	const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
	const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
	return [
		0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
		1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
		0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
	];
}

export function fromLab([L, a, b]: Lab): RGB {
	const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
	return [
		byte(gamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)),
		byte(gamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)),
		byte(gamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)),
	];
}

const dist = (p: Lab, q: Lab) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;

function nearest(p: Lab, labs: Lab[]): number {
	let best = 0;
	let min = Infinity;
	for (let i = 0; i < labs.length; i++) {
		const d = dist(p, labs[i]);
		if (d < min) {
			min = d;
			best = i;
		}
	}
	return best;
}

/** a color (0xRRGGBB) and how many pixels have it */
type Use = { c: number; n: number; lab: Lab };

const unpack = (c: number): RGB => [c >> 16, (c >> 8) & 255, c & 255];

/** all of them, most used first */
const usesOf = (points: Map<number, number>): Use[] =>
	[...points].map(([c, n]) => ({ c, n, lab: toLab(...unpack(c)) })).sort((a, b) => b.n - a.n || a.c - b.c);

/** `k` of the colors: the most used, then those farthest from the ones chosen (so a small, distinct accent is kept) */
function choose(colors: Use[], k: number): Use[] {
	const seeds = [colors[0]];
	const gap = colors.map((x) => dist(x.lab, seeds[0].lab));
	while (seeds.length < k) {
		let best = 0;
		let max = -1;
		for (let i = 0; i < colors.length; i++) {
			const score = gap[i] * Math.sqrt(colors[i].n);
			if (score > max) {
				max = score;
				best = i;
			}
		}
		seeds.push(colors[best]);
		for (let i = 0; i < colors.length; i++) gap[i] = Math.min(gap[i], dist(colors[i].lab, colors[best].lab));
	}
	return seeds;
}

/** k-means in OKLab */
function buildPalette(points: Map<number, number>, k: number): RGB[] {
	const colors = usesOf(points);
	if (colors.length <= k) return colors.map(({ c }) => unpack(c));
	let labs = choose(colors, k).map((x) => x.lab);
	for (let round = 0; round < 12; round++) {
		const sum = labs.map(() => [0, 0, 0, 0]);
		for (const { lab, n } of colors) {
			const s = sum[nearest(lab, labs)];
			s[0] += lab[0] * n;
			s[1] += lab[1] * n;
			s[2] += lab[2] * n;
			s[3] += n;
		}
		labs = sum.map((s, i) => (s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : labs[i]));
	}
	return labs.map(fromLab);
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const KERNELS: Record<'floyd' | 'atkinson', [dx: number, dy: number, w: number][]> = {
	floyd: [
		[1, 0, 7 / 16],
		[-1, 1, 3 / 16],
		[0, 1, 5 / 16],
		[1, 1, 1 / 16],
	],
	atkinson: [
		[1, 0, 1 / 8],
		[2, 0, 1 / 8],
		[-1, 1, 1 / 8],
		[0, 1, 1 / 8],
		[1, 1, 1 / 8],
		[0, 2, 1 / 8],
	],
};

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** ordered dithering: `lab` as a mix of its nearest color, `j`, and the one that best makes up the rest; `threshold` says which */
function mix(lab: Lab, j: number, labs: Lab[], strength: number, threshold: number): number {
	const from = labs[j];
	let min = dist(lab, from);
	let other = j;
	let share = 0;
	for (let i = 0; i < labs.length; i++) {
		const to = labs[i];
		const apart = dist(from, to);
		if (!apart) continue;
		let along = 0;
		for (let k = 0; k < 3; k++) along += (lab[k] - from[k]) * (to[k] - from[k]);
		const t = clamp(along / apart, 0, 0.5);
		const left = (k: number) => lab[k] - from[k] - (to[k] - from[k]) * t;
		// (colors far apart make a harsh pattern: only when they're worth it)
		const cost = left(0) ** 2 + left(1) ** 2 + left(2) ** 2 + 0.05 * t * apart;
		if (cost < min) {
			min = cost;
			other = i;
			share = t;
		}
	}
	// the same pattern whichever of the two is the nearest
	return (other > j ? threshold : 1 - threshold) < share * strength ? other : j;
}

/** `rgba` is `size` × `size`, 4 bytes per pixel */
export function quantize(rgba: ArrayLike<number>, size: number, options: QuantizeOptions): Sprite {
	const { dither, strength, alphaCutoff } = options;
	const count = size * size;
	const solid = Array.from({ length: count }, (_, i) => rgba[i * 4 + 3] >= alphaCutoff);
	const transparent = solid.includes(false);
	const most = Math.max(1, Math.min(options.colors, MAX_COLORS - +transparent));
	let palette: RGB[];
	if (options.palette?.length) {
		palette = options.palette;
	} else {
		const points = new Map<number, number>();
		for (let i = 0; i < count; i++) {
			if (!solid[i]) continue;
			const c = (rgba[i * 4] << 16) | (rgba[i * 4 + 1] << 8) | rgba[i * 4 + 2];
			points.set(c, (points.get(c) ?? 0) + 1);
		}
		palette = points.size ? buildPalette(points, most) : [];
	}
	const labs = palette.map((c) => toLab(...c));
	const pixels = new Array<number>(count).fill(-1);
	// all in OKLab, where the nearest color is chosen too: were errors spread in RGB, a color the palette can't make would
	// pile up in a channel that doesn't change the choice (pink in black and white: all white)
	const work = new Float32Array(count * 3);
	for (let i = 0; i < count; i++) if (solid[i]) work.set(toLab(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]), i * 3);
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			const i = y * size + x;
			if (!solid[i] || !palette.length) continue;
			// (what can't be made is dropped, not passed on forever)
			const lab: Lab = [clamp(work[i * 3], 0, 1), clamp(work[i * 3 + 1], -0.4, 0.4), clamp(work[i * 3 + 2], -0.4, 0.4)];
			const j = nearest(lab, labs);
			pixels[i] = dither === 'bayer' ? mix(lab, j, labs, strength, (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16) : j;
			if (dither !== 'floyd' && dither !== 'atkinson') continue;
			for (const [dx, dy, w] of KERNELS[dither]) {
				const X = x + dx;
				const Y = y + dy;
				if (X < 0 || X >= size || Y >= size || !solid[Y * size + X]) continue;
				for (let k = 0; k < 3; k++) work[(Y * size + X) * 3 + k] += (lab[k] - labs[j][k]) * strength * w;
			}
		}
	}
	const sprite = compact({ size, palette: transparent ? [null, ...palette] : palette, pixels: pixels.map((p) => p + (transparent ? 1 : 0)) });
	if (sprite.palette.length - +transparent <= most) return sprite;
	// too many of a set palette's: again with the ones that matter most
	const uses = new Map<number, number>();
	for (const p of sprite.pixels) {
		const c = sprite.palette[p];
		if (c) uses.set((c[0] << 16) | (c[1] << 8) | c[2], (uses.get((c[0] << 16) | (c[1] << 8) | c[2]) ?? 0) + 1);
	}
	return quantize(rgba, size, { ...options, palette: choose(usesOf(uses), most).map(({ c }) => unpack(c)) });
}

/** drop unused and duplicate colors, transparent first, then most used first */
export function compact({ size, palette, pixels }: Sprite): Sprite {
	const key = (c: RGB | null) => (c ? (c[0] << 16) | (c[1] << 8) | c[2] : -1);
	const uses = new Map<number, number>();
	for (const p of pixels) uses.set(key(palette[p]), (uses.get(key(palette[p])) ?? 0) + 1);
	const order = [...uses.keys()].sort((a, b) => (a < 0 ? -1 : b < 0 ? 1 : uses.get(b)! - uses.get(a)! || a - b));
	const index = new Map(order.map((k, i) => [k, i]));
	return {
		size,
		palette: order.map((k) => (k < 0 ? null : [k >> 16, (k >> 8) & 255, k & 255])),
		pixels: pixels.map((p) => index.get(key(palette[p]))!),
	};
}
