import { expect, test } from 'bun:test';
import { type Address, zeroAddress } from 'viem';
import { recordResolver } from '../src/lib/primary';

const at = (n: number) => `0x${String(n).padStart(40, '0')}` as Address;
const [V2_MIRROR, V1_MIRROR, V1, V2, OLD] = [1, 2, 3, 4, 5].map(at);

/** resolvers, by what they call next, or the ids they support */
function chain(resolvers: Record<Address, { next: Address; offchain?: boolean } | string[] | Error>) {
	const calls: string[] = [];
	const readContract = async ({ address, functionName, args }: { address: Address; functionName: string; args: [string] }) => {
		calls.push(functionName);
		const it = resolvers[address];
		if (it instanceof Error) throw it;
		if (functionName === 'supportsInterface') return Array.isArray(it) ? it.includes(args[0]) : args[0] === '0xeea330f9';
		if (Array.isArray(it)) throw new Error('called getResolver() on one that has none');
		// a.eth, DNS-encoded
		expect(args[0]).toBe('0x01610365746800');
		return [it.next, it.offchain ?? false];
	};
	return { client: { readContract } as unknown as Parameters<typeof recordResolver>[0], calls };
}
const find = (resolvers: Parameters<typeof chain>[0], from: Address) => recordResolver(chain(resolvers).client, 'a.eth', from);

test('the resolver with the records: through the ones that call others, and how it is set', async () => {
	expect(await find({ [V1]: ['0x59d1d43c'] }, V1)).toEqual({ address: V1, byName: false });
	expect(await find({ [V2]: ['0xc7279f88'] }, V2)).toEqual({ address: V2, byName: true });
	expect(await find({ [V1_MIRROR]: { next: V1 }, [V1]: [] }, V1_MIRROR)).toEqual({ address: V1, byName: false });
	expect(await find({ [V1_MIRROR]: { next: V2_MIRROR }, [V2_MIRROR]: { next: V2 }, [V2]: ['0xc7279f88'] }, V1_MIRROR)).toEqual({ address: V2, byName: true });
	// older than supportsInterface()
	expect(await find({ [OLD]: new Error('execution reverted') }, OLD)).toEqual({ address: OLD, byName: false });
});

test("the ones that can't be set say why", async () => {
	expect(find({ [V1_MIRROR]: { next: V1, offchain: true } }, V1_MIRROR)).rejects.toThrow("a.eth's records are offchain");
	expect(find({ [V1_MIRROR]: { next: zeroAddress } }, V1_MIRROR)).rejects.toThrow('a.eth has no resolver');
	expect(find({ [V1_MIRROR]: { next: V2_MIRROR }, [V2_MIRROR]: { next: V1_MIRROR } }, V1_MIRROR)).rejects.toThrow('goes around in circles');
	// not taken for an old one when it couldn't be asked
	expect(find({ [V1]: new Error('fetch failed') }, V1)).rejects.toThrow('fetch failed');
});
