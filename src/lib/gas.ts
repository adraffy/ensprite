// What minting or redrawing costs, worked out here: no RPC, so it can follow every stroke. test/e2e.test.ts checks it
// against receipts.

/** everything but the calldata and the stored bytes, measured */
const FIRST_MINT = 107_400;
/** you already have one: your balance isn't a new storage slot */
const MINT = 90_300;
const UPDATE = 66_700;

export type Action = 'first' | 'mint' | 'update';

/** gas for a sprite of `length` encoded bytes */
export function gasFor(action: Action, length: number): number {
	const words = Math.ceil(length / 32);
	// stored: 200 a byte; sent: 16 a byte (a zero is 4, but few are), and the padding's zeros
	const perByte = 200 * length + 16 * length + 4 * (words * 32 - length) + 8 * words;
	return (action === 'first' ? FIRST_MINT : action === 'mint' ? MINT : UPDATE) + perByte;
}
