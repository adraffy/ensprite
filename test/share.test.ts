import { expect, test } from 'bun:test';
import { sameDrawing } from '../src/lib/bitmap';
import type { Sprite } from '../src/lib/codec';
import { drawingIn, linkToDrawing } from '../src/lib/share';

test('a drawing in a link', () => {
	const random = (size: number, colors: number, clear: boolean): Sprite => {
		const palette = Array.from({ length: colors }, (_, i): Sprite['palette'][0] => (clear && !i ? null : [(i * 89) & 255, (i * 37) & 255, i]));
		return { size, palette, pixels: Array.from({ length: size * size }, (_, i) => (i * 7919 + (i >> 3)) % colors) };
	};
	for (const sprite of [random(8, 2, true), random(24, 11, false), random(64, 64, true)]) {
		const link = linkToDrawing(sprite);
		// nothing that has to be escaped, and short enough to paste
		expect(link).toMatch(/^#draw\/[\w-]+$/);
		expect(link.length).toBeLessThan(6000);
		expect(sameDrawing(drawingIn(link)!, sprite)).toBe(true);
		for (let cut = 1; cut < 12; cut++) expect(() => drawingIn(link.slice(0, -cut))).toThrow('damaged');
	}
	for (const other of ['', '#1', '#nick.eth', '#sepolia/1']) expect(drawingIn(other)).toBeUndefined();
	for (const damaged of ['#draw/', '#draw/A', '#draw/%%%', '#draw/_____w']) expect(() => drawingIn(damaged)).toThrow('damaged');
});
