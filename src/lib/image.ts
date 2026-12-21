// A pasted, dropped or picked image → the RGBA of a small square, before colors are reduced.

import { backdrop, CLEAR, findArt } from './bitmap';

export type Source = { name: string; width: number; height: number; rgba: Uint8ClampedArray };

/** in the source's pixels; it may reach outside the image (transparent there) */
export type Crop = { x: number; y: number; size: number };

export type Sampling = 'average' | 'nearest';

export type Adjust = { brightness: number; contrast: number; saturation: number };

/** bigger images are shrunk to this first: plenty for 64 pixels, and quick to crop */
const MAX_SOURCE = 1024;

export async function loadImage(blob: Blob, name: string): Promise<Source> {
	const url = URL.createObjectURL(blob);
	try {
		const img = new Image();
		img.src = url;
		await img.decode();
		// (an SVG without a size has none)
		const w = img.naturalWidth || 512;
		const h = img.naturalHeight || 512;
		const k = Math.min(1, MAX_SOURCE / Math.max(w, h));
		const width = Math.max(1, Math.round(w * k));
		const height = Math.max(1, Math.round(h * k));
		const canvas = new OffscreenCanvas(width, height);
		const ctx = canvas.getContext('2d')!;
		ctx.imageSmoothingQuality = 'high';
		ctx.drawImage(img, 0, 0, width, height);
		return { name, width, height, rgba: ctx.getImageData(0, 0, width, height).data };
	} catch {
		throw new Error(`Can't read ${name} as an image`);
	} finally {
		URL.revokeObjectURL(url);
	}
}

/** the biggest centered square */
export function centerCrop({ width, height }: Source): Crop {
	const size = Math.min(width, height);
	return { x: (width - size) / 2, y: (height - size) / 2, size };
}

/** the smallest square around all of the image */
export function fitCrop({ width, height }: Source): Crop {
	const size = Math.max(width, height);
	return { x: (width - size) / 2, y: (height - size) / 2, size };
}

/** whole source pixels, inside fitCrop */
export function clampCrop(source: Source, { x, y, size }: Crop): Crop {
	const view = fitCrop(source);
	const s = Math.round(Math.max(Math.min(4, view.size), Math.min(view.size, size)));
	const within = (v: number, from: number) => Math.round(Math.max(from, Math.min(from + view.size - s, v)));
	return { x: within(x, view.x), y: within(y, view.y), size: s };
}

/** zoom around the crop's middle */
export function zoomCrop(source: Source, crop: Crop, size: number): Crop {
	return clampCrop(source, { x: crop.x + (crop.size - size) / 2, y: crop.y + (crop.size - size) / 2, size });
}

/** shrink the cropped square to `n` × `n`: each pixel the average of the area it covers, or its middle pixel */
export function sample({ width, height, rgba }: Omit<Source, 'name'>, crop: Crop, n: number, sampling: Sampling): Float32Array {
	const out = new Float32Array(n * n * 4);
	const cell = crop.size / n;
	for (let y = 0; y < n; y++) {
		for (let x = 0; x < n; x++) {
			const o = (y * n + x) * 4;
			const x0 = crop.x + x * cell;
			const y0 = crop.y + y * cell;
			if (sampling === 'nearest' || cell <= 1) {
				const X = Math.floor(x0 + cell / 2);
				const Y = Math.floor(y0 + cell / 2);
				if (X >= 0 && Y >= 0 && X < width && Y < height) out.set(rgba.subarray((Y * width + X) * 4, (Y * width + X) * 4 + 4), o);
				continue;
			}
			let r = 0;
			let g = 0;
			let b = 0;
			let a = 0;
			for (let Y = Math.max(0, Math.floor(y0)); Y < Math.min(height, y0 + cell); Y++) {
				const wy = Math.min(y0 + cell, Y + 1) - Math.max(y0, Y);
				for (let X = Math.max(0, Math.floor(x0)); X < Math.min(width, x0 + cell); X++) {
					const i = (Y * width + X) * 4;
					const w = wy * (Math.min(x0 + cell, X + 1) - Math.max(x0, X)) * rgba[i + 3];
					r += rgba[i] * w;
					g += rgba[i + 1] * w;
					b += rgba[i + 2] * w;
					a += w;
				}
			}
			if (a) out.set([r / a, g / a, b / a, a / (cell * cell)], o);
		}
	}
	return out;
}

/** the image cropped to its art, in the middle of a square. Colors close to what's around it count as around it (JPEG) */
export function trimSource(source: Source): Source {
	const { name, width, height, rgba } = source;
	const at = (x: number, y: number) => (y * width + x) * 4;
	// (a corner's color, coarsely: almost the same is the same)
	const around = backdrop(source, (x, y) => {
		const i = at(x, y);
		return rgba[i + 3] < 128 ? CLEAR : ((rgba[i] >> 4) << 8) | ((rgba[i + 1] >> 4) << 4) | (rgba[i + 2] >> 4);
	});
	const art = findArt(width, height, (x, y) => {
		const i = at(x, y);
		if (around === CLEAR) return rgba[i + 3] >= 128;
		return rgba[i + 3] < 128 || [0, 1, 2].some((j) => Math.abs(rgba[i + j] - rgba[j]) > 24);
	});
	if (!art) return source;
	const size = Math.max(art.width, art.height);
	const dx = Math.floor((size - art.width) / 2);
	const dy = Math.floor((size - art.height) / 2);
	const out = new Uint8ClampedArray(size * size * 4);
	if (around !== CLEAR) for (let i = 0; i < out.length; i += 4) out.set(rgba.subarray(0, 4), i);
	for (let y = 0; y < art.height; y++) {
		const from = at(art.x, art.y + y);
		out.set(rgba.subarray(from, from + art.width * 4), ((y + dy) * size + dx) * 4);
	}
	return { name, width: size, height: size, rgba: out };
}

/** each from -1 to 1, 0 is no change */
export function adjust(rgba: Float32Array, { brightness, contrast, saturation }: Adjust): Float32Array {
	if (!brightness && !contrast && !saturation) return rgba;
	const out = rgba.slice();
	const c = contrast < 0 ? 1 + contrast : 1 + contrast * 2;
	const s = saturation < 0 ? 1 + saturation : 1 + saturation * 2;
	for (let i = 0; i < out.length; i += 4) {
		const gray = 0.299 * out[i] + 0.587 * out[i + 1] + 0.114 * out[i + 2];
		for (let j = 0; j < 3; j++) {
			const v = (gray + (out[i + j] - gray) * s - 128) * c + 128 + brightness * 128;
			out[i + j] = Math.max(0, Math.min(255, v));
		}
	}
	return out;
}
