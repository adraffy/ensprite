import { expect, test } from 'bun:test';
import { largestRect, regionsOf } from '../src/lib/regions';

const grid = (...rows: string[]) => [...rows.join('')];

test('equal neighbors are one region', () => {
	expect(regionsOf(grid('aab', 'abb', 'ccc'), 3)).toEqual([
		[0, 1, 3],
		[2, 4, 5],
		[6, 7, 8],
	]);
});

test('not diagonally, nor from the end of a row to the next', () => {
	expect(regionsOf(grid('ab', 'ba'), 2)).toHaveLength(4);
	expect(regionsOf(grid('bba', 'abb'), 3)).toEqual([[0, 1, 4, 5], [2], [3]]);
});

test('around a corner', () => {
	expect(regionsOf(grid('aba', 'aba', 'aaa'), 3)).toEqual([
		[0, 2, 3, 5, 6, 7, 8],
		[1, 4],
	]);
});

test('the label goes in the largest rectangle', () => {
	const at = (...rows: string[]) => largestRect(regionsOf(grid(...rows), rows[0].length)[0], rows[0].length);
	expect(at('a')).toEqual({ x: 0, y: 0, w: 1, h: 1 });
	expect(at('aaa', 'aaa')).toEqual({ x: 0, y: 0, w: 3, h: 2 });
	expect(at('aab', 'aaa', 'aaa')).toEqual({ x: 0, y: 1, w: 3, h: 2 });
	// as large, but wider
	expect(at('abb', 'abb', 'aaa')).toEqual({ x: 0, y: 2, w: 3, h: 1 });
});
