// The sprite format: what an ENSprite stores. contracts/SpriteCodec.sol decodes the same bytes; docs/format.md is the
// spec. Change them together (test/fixtures ties them: `bun run fixtures`).
//
//   byte 0    bit 7: has transparency, bits 0-5: size - 1
//   byte 1    number of colors, not counting transparent
//   3 × n     the colors, RGB
//   the rest  the pixels, range coded: is it the color to the left? the one above (or above right)? else which other?

import type { RGB } from './quantize';

export const MAX_SIZE = 64;
/** counting transparent */
export const MAX_COLORS = 64;

/** a square image: rows of palette indexes; `null` is transparent, only ever the first color */
export type Sprite = { size: number; palette: (RGB | null)[]; pixels: number[] };

/** eg. `32px • 12 colors`, not counting transparent (they're all square) */
export const describeSize = (size: number, colors: number) => `${size}px • ${colors} color${colors === 1 ? '' : 's'}`;
export const describe = ({ size, palette }: Sprite) => describeSize(size, palette.filter(Boolean).length);

/** what a pixel is made of: bits with a learned probability, and picks among `n` equally likely choices */
type Coder = {
	bit(context: number, bit?: boolean): boolean;
	pick(n: number, choice?: number): number;
};

/** the probability (of 65536) that a bit is 1, per context; learns fast at first, then settles (within 31 to 65505) */
class Model {
	p = new Array<number>(32).fill(1 << 15);
	d = new Array<number>(32).fill(3);
	update(context: number, bit: boolean) {
		const d = this.d[context];
		if (bit) this.p[context] += Math.floor(((65536 - this.p[context]) * 2) / d);
		else this.p[context] -= Math.floor((this.p[context] * 2) / d);
		if (d < 63) this.d[context] = d + 2;
	}
}

/** visit every pixel, the same way in both directions: to write `known` pixels, or to read them */
function walk(size: number, colors: number, coder: Coder, known?: number[]): number[] {
	const pixels = new Array<number>(size * size);
	const at = (x: number, y: number) => (x < 0 || y < 0 || x >= size ? -1 : pixels[y * size + x]);
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			const value = known?.[y * size + x];
			const left = at(x - 1, y);
			const up = at(x, y - 1);
			const corner = at(x - 1, y - 1);
			const right = at(x + 1, y - 1);
			const context = +(left === up) | (+(corner === left) << 1) | (+(corner === up) << 2) | (+(right === up) << 3);
			// is it the color to the left, or else the first different one above? (the last color possible needs no bit)
			const second = up === left ? right : up;
			const ruledOut: number[] = [];
			let color: number | undefined;
			for (const [i, guess] of [left, second].entries()) {
				if (guess < 0 || ruledOut.includes(guess)) continue;
				if (ruledOut.length === colors - 1 || coder.bit(i * 16 + context, value === undefined ? undefined : value === guess)) {
					color = guess;
					break;
				}
				ruledOut.push(guess);
			}
			// else one of the others
			if (color === undefined) {
				ruledOut.sort((a, b) => a - b);
				const n = colors - ruledOut.length;
				color = n > 1 ? coder.pick(n, value === undefined ? undefined : value - ruledOut.filter((c) => c < value).length) : 0;
				for (const c of ruledOut) if (color >= c) color++;
			}
			pixels[y * size + x] = color;
		}
	}
	return pixels;
}

export function encode({ size, palette, pixels }: Sprite): Uint8Array {
	const clear = palette[0] === null;
	const colors = (clear ? palette.slice(1) : palette) as RGB[];
	if (!(size >= 1 && size <= MAX_SIZE)) throw new Error(`Size must be 1 to ${MAX_SIZE}`);
	if (!(palette.length >= 1 && palette.length <= MAX_COLORS)) throw new Error(`At most ${MAX_COLORS} colors`);
	if (colors.includes(null!)) throw new Error('Transparent must be the first color');
	if (pixels.length !== size * size || pixels.some((p) => !(p >= 0 && p < palette.length))) throw new Error('Bad pixels');

	const model = new Model();
	let low = 0n;
	let range = 1n << 64n;
	let bits = 64;
	const narrow = (skip: bigint, to: bigint) => {
		low += skip;
		range = to;
		if (range < 1n << 32n) {
			low <<= 32n;
			range <<= 32n;
			bits += 32;
		}
	};
	walk(
		size,
		palette.length,
		{
			bit(context, bit) {
				const bound = (range >> 16n) * BigInt(model.p[context]);
				if (bit) narrow(0n, bound);
				else narrow(bound, range - bound);
				model.update(context, bit!);
				return bit!;
			},
			pick(n, choice) {
				const unit = range / BigInt(n);
				narrow(unit * BigInt(choice!), unit);
				return choice!;
			},
		},
		pixels,
	);
	// the shortest bytes that land in [low, low + range) once padded with zeros
	let length = 0;
	let value = 0n;
	for (; ; length++) {
		const unit = 1n << BigInt(bits - length * 8);
		value = (low + unit - 1n) / unit;
		if (value * unit < low + range) break;
	}
	const head = [(clear ? 0x80 : 0) | (size - 1), colors.length, ...colors.flat()];
	const out = new Uint8Array(head.length + length);
	out.set(head);
	for (let i = out.length - 1; i >= head.length; i--) {
		out[i] = Number(value & 255n);
		value >>= 8n;
	}
	return out;
}

/** how many bytes `encode` would take (within one), without the big numbers */
export function encodedLength({ size, palette, pixels }: Sprite): number {
	const model = new Model();
	let bits = 0;
	walk(
		size,
		palette.length,
		{
			bit(context, bit) {
				const p = model.p[context] / 65536;
				bits -= Math.log2(bit ? p : 1 - p);
				model.update(context, bit!);
				return bit!;
			},
			pick(n, choice) {
				bits += Math.log2(n);
				return choice!;
			},
		},
		pixels,
	);
	return 2 + palette.filter(Boolean).length * 3 + Math.ceil(bits / 8);
}

/** throws on what the contract refuses to mint; anything else decodes to some image */
export function decode(data: Uint8Array): Sprite {
	if (data.length < 2) throw new Error('Not a sprite');
	const clear = data[0] >= 0x80;
	const size = (data[0] & 0x7f) + 1;
	const start = 2 + data[1] * 3;
	const palette: (RGB | null)[] = clear ? [null] : [];
	for (let i = 2; i < start; i += 3) palette.push([data[i], data[i + 1], data[i + 2]]);
	if (size > MAX_SIZE || !palette.length || palette.length > MAX_COLORS || data.length < start) throw new Error('Not a sprite');

	const model = new Model();
	let pos = start;
	const next = () => {
		let n = 0n;
		for (let i = 0; i < 4; i++) n = (n << 8n) | BigInt(data[pos++] ?? 0);
		return n;
	};
	let code = (next() << 32n) | next();
	let range = 1n << 64n;
	const narrow = (skip: bigint, to: bigint) => {
		code -= skip;
		range = to;
		if (range < 1n << 32n) {
			code = (code << 32n) | next();
			range <<= 32n;
		}
	};
	const pixels = walk(size, palette.length, {
		bit(context) {
			const bound = (range >> 16n) * BigInt(model.p[context]);
			const bit = code < bound;
			if (bit) narrow(0n, bound);
			else narrow(bound, range - bound);
			model.update(context, bit);
			return bit;
		},
		pick(n) {
			const unit = range / BigInt(n);
			// (what's over the last whole unit is never written)
			const choice = Math.min(Number(code / unit), n - 1);
			narrow(unit * BigInt(choice), unit);
			return choice;
		},
	});
	return { size, palette, pixels };
}
