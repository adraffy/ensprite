import { expect, test } from 'bun:test';
import { sameDrawing } from '../src/lib/bitmap';
import type { Sprite } from '../src/lib/codec';

test('the same drawing, whatever the order of the palette', () => {
	const a: Sprite = { size: 2, palette: [null, [255, 0, 0], [0, 0, 255]], pixels: [0, 1, 2, 1] };
	expect(sameDrawing(a, { size: 2, palette: [null, [0, 0, 255], [255, 0, 0]], pixels: [0, 2, 1, 2] })).toBe(true);
	expect(sameDrawing(a, { ...a, pixels: [0, 1, 2, 2] })).toBe(false);
	expect(sameDrawing(a, { ...a, size: 1, pixels: [0] })).toBe(false);
	expect(sameDrawing({ ...a, size: 1, pixels: [0] }, a)).toBe(false);
});
