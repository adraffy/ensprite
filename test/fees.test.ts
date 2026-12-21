import { expect, test } from 'bun:test';
import { parseGwei } from 'viem';
import { type Fees, formatCost, formatDollars, formatETH, knownUnit } from '../src/lib/useFees';

const at = (gwei: string, usd?: number): Fees => ({ chainId: 1, gasPrice: parseGwei(gwei), usd });

test('costs in dollars and ETH', () => {
	expect(formatCost(152_300, 'usd', at('1.6', 2500))).toBe('61¢');
	expect(formatCost(152_300, 'eth', at('1.6', 2500))).toBe('0.0002 ETH');
	expect(formatCost(152_300, 'eth', at('1.6', 2500), true)).toBe('0.0002');
});

test('too little to matter', () => {
	expect(formatCost(100_000, 'usd', at('0.01', 2500))).toBe('<1¢');
	expect(formatCost(100_000, 'eth', at('0.01', 2500))).toBe('<0.0001 ETH');
	expect([0, 0.0099, 0.01, 0.994, 0.996, 1.4, 99.5, 120.4].map(formatDollars)).toEqual(['<1¢', '<1¢', '1¢', '99¢', '$1.00', '$1.40', '$99.50', '$120']);
	expect([0, 0.00009, 0.0001, 0.01234].map(formatETH)).toEqual(['<0.0001', '<0.0001', '0.0001', '0.0123']);
});

test('until something is known, the closest to it', () => {
	expect(knownUnit('usd', undefined)).toBe('gas');
	expect(knownUnit('eth', undefined)).toBe('gas');
	expect(knownUnit('usd', at('1'))).toBe('eth');
	expect(formatCost(100_000, 'usd', undefined)).toBe('100k gas');
});
