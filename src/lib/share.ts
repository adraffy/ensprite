// A drawing that isn't minted: all of it in a link, or as a file.

import { type Bitmap, toRGBA } from './bitmap';
import { decode, encode, type Sprite } from './codec';

const PREFIX = '#draw/';

/** two bytes that say if a link was cut short or changed: its pixels would still decode, to another drawing (Fletcher-16) */
function checksum(data: Uint8Array): [number, number] {
	let [a, b] = [0, 0];
	for (const byte of data) {
		a = (a + byte + 1) % 255;
		b = (b + a) % 255;
	}
	return [a, b];
}

/** a link with the whole drawing in it, as it would be stored, and a checksum (after the site's address) */
export function linkToDrawing(sprite: Sprite): string {
	const data = encode(sprite);
	return PREFIX + btoa(String.fromCharCode(...data, ...checksum(data))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** the drawing in a link, undefined: it's another kind of link */
export function drawingIn(hash: string): Sprite | undefined {
	if (!hash.startsWith(PREFIX)) return;
	try {
		const bytes = Uint8Array.from(atob(hash.slice(PREFIX.length).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
		const data = bytes.subarray(0, -2);
		if (checksum(data).join() === bytes.subarray(-2).join()) return decode(data);
	} catch {}
	throw new Error('The drawing in this link is damaged: it may have been cut short');
}

/** as a PNG with each pixel `scale` pixels wide */
export async function toPNG(bitmap: Bitmap, scale: number): Promise<Blob> {
	const { size } = bitmap;
	const small = new OffscreenCanvas(size, size);
	small.getContext('2d')!.putImageData(new ImageData(toRGBA(bitmap), size, size), 0, 0);
	const canvas = new OffscreenCanvas(size * scale, size * scale);
	const context = canvas.getContext('2d')!;
	context.imageSmoothingEnabled = false;
	context.drawImage(small, 0, 0, size * scale, size * scale);
	return canvas.convertToBlob({ type: 'image/png' });
}

export function download(blob: Blob, name: string) {
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = name;
	a.click();
	setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
