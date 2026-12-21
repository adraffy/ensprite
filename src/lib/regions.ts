// Equal neighbors in a grid, as regions with one label each (the grid of prices). Cells are indexes, row by row.

export type Rect = { x: number; y: number; w: number; h: number };

/** cells with equal values that touch, but for diagonally */
export function regionsOf(values: readonly string[], width: number): number[][] {
	const seen = new Set<number>();
	const regions: number[][] = [];
	for (let start = 0; start < values.length; start++) {
		if (seen.has(start)) continue;
		seen.add(start);
		const region = [start];
		// (grows while it's gone through)
		for (const i of region) {
			const x = i % width;
			for (const j of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
				if (j < 0 || j >= values.length || seen.has(j) || values[j] !== values[start]) continue;
				seen.add(j);
				region.push(j);
			}
		}
		regions.push(region.sort((a, b) => a - b));
	}
	return regions;
}

/** the largest rectangle inside of a region, where its label fits best (of equal ones, the widest) */
export function largestRect(region: readonly number[], width: number): Rect {
	const inside = new Set(region);
	let best: Rect = { x: 0, y: 0, w: 0, h: 0 };
	for (const start of region) {
		const x = start % width;
		const y = (start - x) / width;
		let max = width - x;
		for (let h = 1; max > 0; h++) {
			let w = 0;
			while (w < max && inside.has(start + (h - 1) * width + w)) w++;
			max = w;
			const more = w * h - best.w * best.h;
			if (more > 0 || (!more && w > best.w)) best = { x, y, w, h };
		}
	}
	return best;
}
