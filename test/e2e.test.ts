import { afterAll, beforeAll, expect, test } from 'bun:test';
import { encodeFunctionData, type Hex, parseEventLogs, toHex } from 'viem';
import { account, launch } from '../scripts/chain';
import { sample } from '../scripts/fixtures';
import { decode, encode } from '../src/lib/codec';
import { gasFor } from '../src/lib/gas';
import { ABI, type Client, readOwned, readToken } from '../src/lib/nft';
import { toSVG } from '../src/lib/svg';
import fixtures from './fixtures/sprites.json';

let chain: Awaited<ReturnType<typeof launch>>;
beforeAll(async () => {
	chain = await launch(18546);
});
afterAll(() => chain?.anvil.kill());

test('the contract draws exactly what the app previews', async () => {
	const { client, address } = chain;
	for (const [i, data] of fixtures.data.entries()) {
		const svg = await client.readContract({ address, abi: ABI, functionName: 'render', args: [data as Hex] });
		if (svg !== toSVG(decode(Buffer.from(data.slice(2), 'hex')))) throw new Error(`different: ${fixtures.names[i]}`);
	}
}, 30_000);

test('mint, read back, redraw; gas estimates are within 1%', async () => {
	const { client, address, wallet } = chain;
	const alice = wallet(1);
	const send = async (args: { functionName: 'mint'; args: [Hex, Hex] } | { functionName: 'update'; args: [bigint, Hex] }) => {
		const hash = await alice.sendTransaction({ to: address, data: encodeFunctionData({ abi: ABI, ...args }) });
		return client.waitForTransactionReceipt({ hash });
	};
	// the first mint ever also pays for the contract's counter
	await wallet(2).writeContract({ address, abi: ABI, functionName: 'mint', args: [account(2).address, toHex(encode(sample('blob', 8, 2, true)))] });
	const off: string[] = [];
	let first = true;
	for (const [size, colors] of [[8, 2], [16, 4], [24, 8], [32, 16], [64, 2], [64, 32]]) {
		const sprite = sample('blob', size, colors, false);
		const data = encode(sprite);
		const mint = await send({ functionName: 'mint', args: [account(1).address, toHex(data)] });
		const id = parseEventLogs({ abi: ABI, eventName: 'Transfer', logs: mint.logs })[0].args.id;
		expect((await readToken(client as unknown as Client, address, id)).sprite).toEqual(sprite);
		const update = await send({ functionName: 'update', args: [id, toHex(data)] });
		for (const [action, gas] of [[first ? 'first' : 'mint', mint.gasUsed], ['update', update.gasUsed]] as const) {
			const guess = gasFor(action, data.length);
			if (Math.abs(guess - Number(gas)) > Number(gas) / 100) off.push(`${action} ${data.length} bytes: ${gas}, not ${guess}`);
		}
		first = false;
	}
	expect(off).toEqual([]);
	const owned = await readOwned(client as unknown as Client, address, account(1).address);
	expect(owned.map((t) => t.id)).toEqual([7n, 6n, 5n, 4n, 3n, 2n]);
}, 30_000);
