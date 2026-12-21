// A sprite as an SVG, character for character what the contract returns (SpriteCodec.toSVG): a preview is exactly what's
// minted, and thumbnails don't have to be drawn by an RPC. test/e2e.test.ts holds them together.

import type { Sprite } from './codec';

export function toSVG({ size, palette, pixels }: Sprite): string {
	const paths = palette.map(() => '');
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; ) {
			const start = x;
			const color = pixels[y * size + x];
			while (x < size && pixels[y * size + x] === color) x++;
			paths[color] += `M${start} ${y}h${x - start}v1H${start}`;
		}
	}
	const width = Math.floor((511 + size) / size) * size;
	let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${width}" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges">`;
	palette.forEach((c, i) => {
		if (!c) return;
		const hex = c.map((v) => v.toString(16).padStart(2, '0')).join('');
		if (!i) svg += `<path fill="#${hex}" d="M0 0h${size}v${size}H0"/>`;
		else if (paths[i]) svg += `<path fill="#${hex}" d="${paths[i]}M0 0h1"/>`;
	});
	return `${svg}</svg>`;
}

export const toDataURL = (sprite: Sprite) => `data:image/svg+xml,${encodeURIComponent(toSVG(sprite))}`;
