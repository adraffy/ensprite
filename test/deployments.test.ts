import { expect, test } from 'bun:test';
import { mainnet, sepolia } from 'viem/chains';
import { contractOn } from '../src/lib/nft';

test.each([mainnet, sepolia])('the address on $name is the one in deployments/', async ({ id }) => {
	const { address, chainId } = await Bun.file(`${import.meta.dir}/../deployments/${id}/ENSprite/v1.json`).json();
	expect(chainId).toBe(id);
	expect(contractOn(id)).toBe(address);
});
