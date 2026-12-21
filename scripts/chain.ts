// A local chain with the contract and a few sprites on it, for `bun run dev`. `bun run chain`

import { createPublicClient, createWalletClient, http, type Address, type Hex, toHex } from 'viem';
import { mnemonicToAccount } from 'viem/accounts';
import { foundry } from 'viem/chains';
import { encode } from '../src/lib/codec';
import { ABI } from '../src/lib/nft';
import { sample } from './fixtures';

/** anvil's accounts */
export const account = (addressIndex: number) => mnemonicToAccount('test test test test test test test test test test test junk', { addressIndex });

export async function launch(port: number) {
	const anvil = Bun.spawn(['anvil', '--port', String(port), '--silent'], { stdout: 'inherit', stderr: 'inherit' });
	const transport = http(`http://127.0.0.1:${port}`);
	const client = createPublicClient({ chain: foundry, transport, pollingInterval: 50 });
	const wallet = (i: number) => createWalletClient({ account: account(i), chain: foundry, transport });
	while (!(await client.getChainId().catch(() => 0))) {
		if (anvil.exitCode !== null) throw new Error(`anvil didn't start (is port ${port} taken?)`);
		await Bun.sleep(50);
	}
	const { bytecode } = (await Bun.file(new URL('../out/ENSprite.sol/ENSprite.json', import.meta.url)).json()) as { bytecode: { object: Hex } };
	const { contractAddress } = await client.waitForTransactionReceipt({ hash: await wallet(0).deployContract({ abi: ABI, bytecode: bytecode.object }) });
	return { anvil, client, wallet, address: contractAddress as Address };
}

if (import.meta.main) {
	const { anvil, address, wallet } = await launch(8545);
	for (const [i, size] of [16, 24, 32].entries())
		await wallet(1).writeContract({ address, abi: ABI, functionName: 'mint', args: [account(1).address, toHex(encode(sample('blob', size, 4 + i * 4, i % 2 === 0)))] });
	console.log(`ENSprite is at ${address}, sprites 1 to 3 are ${account(1).address}'s. Now: bun run dev`);
	await anvil.exited;
}
