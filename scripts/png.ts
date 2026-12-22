// PNG files, without a canvas.

import { crc32, deflateSync } from 'node:zlib';
import { CLEAR, fromSprite, toRGB } from '../src/lib/bitmap';
import type { Sprite } from '../src/lib/codec';

function chunk(type: string, data: Uint8Array): Buffer {
	const out = Buffer.alloc(data.length + 12);
	out.writeUInt32BE(data.length);
	out.write(type, 4, 'latin1');
	out.set(data, 8);
	out.writeUInt32BE(crc32(out.subarray(4, -4)), out.length - 4);
	return out;
}

/** `rows` are the bytes of each row, after a byte for its filter; `type` is 3 (a palette) or 6 (RGBA) */
function png(width: number, height: number, depth: number, type: number, rows: Uint8Array, ...chunks: Buffer[]): Buffer {
	const head = Buffer.alloc(13);
	head.writeUInt32BE(width);
	head.writeUInt32BE(height, 4);
	head.set([depth, type], 8);
	return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', head), ...chunks, chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', new Uint8Array())]);
}

/** as small as it can be: a pixel each, with a palette. The same drawing is always the same bytes, however it's encoded */
export function spriteToPNG(sprite: Sprite): Buffer {
	const { size, pixels } = fromSprite(sprite);
	const used = new Set(pixels);
	const clear = used.delete(CLEAR);
	const colors = clear ? [CLEAR, ...used] : [...used];
	const index = new Map(colors.map((c, i) => [c, i]));
	const depth = [1, 2, 4, 8].find((d) => colors.length <= 1 << d)!;
	const stride = 1 + Math.ceil((size * depth) / 8);
	const rows = new Uint8Array(size * stride);
	pixels.forEach((c, i) => {
		const bit = (i % size) * depth;
		rows[Math.floor(i / size) * stride + 1 + (bit >> 3)] |= index.get(c)! << (8 - depth - (bit & 7));
	});
	const palette = chunk('PLTE', Uint8Array.from(colors.flatMap((c) => (c === CLEAR ? [0, 0, 0] : toRGB(c)))));
	return png(size, size, depth, 3, rows, palette, ...(clear ? [chunk('tRNS', Uint8Array.of(0))] : []));
}

export function rgbaToPNG(width: number, height: number, rgba: Buffer): Buffer {
	const stride = width * 4;
	const rows = Buffer.alloc(height * (stride + 1));
	for (let y = 0; y < height; y++) {
		const row = rgba.subarray(y * stride, (y + 1) * stride);
		// a row like the one above (most, once upscaled) is stored as the difference: zeros
		if (y && row.equals(rgba.subarray((y - 1) * stride, y * stride))) rows[y * (stride + 1)] = 2;
		else rows.set(row, y * (stride + 1) + 1);
	}
	return png(width, height, 8, 6, rows);
}
