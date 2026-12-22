// The ENSprite contract: where it is, reading sprites, minting and redrawing them.

import { createPublicClient, createWalletClient, custom, type Address, type Chain, type EIP1193Provider, fallback, hexToBytes, http, isAddress, isAddressEqual, parseAbi, parseEventLogs, toHex } from 'viem';
import { foundry, mainnet, sepolia } from 'viem/chains';
import { normalize } from 'viem/ens';
import { decode, encode, type Sprite } from './codec';

export const ABI = parseAbi([
	'function mint(address to, bytes data) returns (uint256 id)',
	'function update(uint256 id, bytes data)',
	'function ownerOf(uint256 id) view returns (address)',
	'function spriteOf(uint256 id) view returns (bytes)',
	'function svgOf(uint256 id) view returns (string)',
	'function tokenURI(uint256 id) view returns (string)',
	'function render(bytes data) pure returns (string)',
	'function totalSupply() view returns (uint128)',
	'function tokensOf(address owner, uint256 start, uint256 count) view returns (uint256[] ids)',
	'event Transfer(address indexed from, address indexed to, uint256 indexed id)',
	'error InvalidSprite()',
	'error NotTokenOwner()',
	'error StoreFailed()',
	'error TokenDoesNotExist()',
	'error TransferToZeroAddress()',
]);

/** the contract, per chain, as in deployments/ */
const DEPLOYMENTS: Record<number, Address | undefined> = {
	[mainnet.id]: '0x1960cf641dF7DD9FBb435D64Fbf9864fdf65Ff41',
	[sepolia.id]: '0x887131108152773ec624A95a7719d4ed8C071D90',
	// `bun run chain`
	[foundry.id]: '0x5FbDB2315678afecb367f032d93F642f64180aa3',
};

const RPCS: Record<number, string[]> = {
	[mainnet.id]: ['https://ethereum-rpc.publicnode.com', 'https://eth.drpc.org'],
	[sepolia.id]: ['https://ethereum-sepolia-rpc.publicnode.com', 'https://sepolia.drpc.org'],
	[foundry.id]: ['http://127.0.0.1:8545'],
};

/** the local chain only while developing */
export const CHAINS: Chain[] = import.meta.env?.DEV ? [foundry, mainnet, sepolia] : [mainnet, sepolia];

export const contractOn = (chainId: number) => DEPLOYMENTS[chainId];

export const explorerURL = (chainId: number) => CHAINS.find((c) => c.id === chainId)?.blockExplorers?.default.url ?? 'https://etherscan.io';

/** the collection on OpenSea, which only has mainnet */
export const OPENSEA_URL = 'https://opensea.io/collection/ensprite';

/** a sprite's page on the explorer (Etherscan's, which the others don't share) */
export const nftURL = (chainId: number, address: Address, id: bigint) => `${explorerURL(chainId)}/nft/${address}/${id}`;

/** calls made together go in one request */
export const publicClient = (chain: Chain) =>
	createPublicClient({ chain, transport: fallback(RPCS[chain.id].map((url) => http(url, { batch: { batchSize: 50 } }))) });

export type Client = ReturnType<typeof publicClient>;

export type Token = { id: bigint; owner: Address; sprite: Sprite };

export async function readToken(client: Client, address: Address, id: bigint): Promise<Token> {
	const token = { address, abi: ABI, args: [id] } as const;
	const [owner, data] = await Promise.all([
		client.readContract({ ...token, functionName: 'ownerOf' }),
		client.readContract({ ...token, functionName: 'spriteOf' }),
	]);
	return { id, owner, sprite: decode(hexToBytes(data)) };
}

/** how many ids to look through per call: 2,300 gas each, so this is under every RPC's limit */
const PAGE = 5000n;

/** an address's sprites, newest first */
export async function readOwned(client: Client, address: Address, owner: Address): Promise<Token[]> {
	const contract = { address, abi: ABI } as const;
	const supply = await client.readContract({ ...contract, functionName: 'totalSupply' });
	const pages = Array.from({ length: Number((supply + PAGE - 1n) / PAGE) }, (_, i) =>
		client.readContract({ ...contract, functionName: 'tokensOf', args: [owner, BigInt(i) * PAGE + 1n, PAGE] }),
	);
	const ids = (await Promise.all(pages)).flat().reverse();
	return Promise.all(
		ids.map(async (id) => ({ id, owner, sprite: decode(hexToBytes(await client.readContract({ ...contract, functionName: 'spriteOf', args: [id] }))) })),
	);
}

/** who a sprite goes to: an address, or an ENS name's */
export async function resolveRecipient(text: string): Promise<Address> {
	if (isAddress(text)) return text;
	if (!text.includes('.')) throw new Error(`Not an address or a name: ${text}`);
	const address = await publicClient(mainnet).getEnsAddress({ name: normalize(text) });
	if (!address) throw new Error(`${text} has no address`);
	return address;
}

/** mint, or redraw token `id`; `onHash` hears the transaction as soon as it's sent */
export async function writeSprite(
	{ client, address, provider, account }: { client: Client; address: Address; provider: EIP1193Provider; account: Address },
	sprite: Sprite,
	target: { to: Address } | { id: bigint },
	onHash: (hash: `0x${string}`) => void,
): Promise<bigint> {
	const wallet = createWalletClient({ account, chain: client.chain, transport: custom(provider) });
	const data = toHex(encode(sprite));
	const contract = { address, abi: ABI, account } as const;
	// simulated first: a readable reason instead of a failed transaction
	let hash: `0x${string}`;
	if ('id' in target) {
		const { request } = await client.simulateContract({ ...contract, functionName: 'update', args: [target.id, data] });
		hash = await wallet.writeContract({ ...request, chain: client.chain });
	} else {
		const { request } = await client.simulateContract({ ...contract, functionName: 'mint', args: [target.to, data] });
		hash = await wallet.writeContract({ ...request, chain: client.chain });
	}
	onHash(hash);
	const receipt = await client.waitForTransactionReceipt({ hash });
	if (receipt.status !== 'success') throw new Error('The transaction failed');
	if ('id' in target) return target.id;
	return parseEventLogs({ abi: ABI, eventName: 'Transfer', logs: receipt.logs })[0].args.id;
}

/** what goes in a name's `avatar` record (ENSIP-12) */
export const avatarString = (chainId: number, address: Address, id: bigint) => `eip155:${chainId}/erc721:${address}/${id}`;

/** the sprite on chain `chainId` that a name's `avatar` record points to, else an error that says what it is instead */
export function avatarSprite(name: string, avatar: string | null, chainId: number, contracts = contractOn): bigint {
	if (!avatar) throw new Error(`${name} has no avatar`);
	const [, chain, address, id] = /^eip155:(\d+)\/erc721:(0x[0-9a-f]{40})\/(\d+)$/i.exec(avatar) ?? [];
	const contract = chain && contracts(Number(chain));
	if (contract && isAddressEqual(contract, address as Address)) {
		if (Number(chain) === chainId) return BigInt(id);
		const other = CHAINS.find((c) => c.id === Number(chain));
		if (other) throw new Error(`${name}'s avatar is ENSprite #${id} on ${other.name}: switch the network to see it`);
	}
	throw new Error(`${name}'s avatar isn't an ENSprite`);
}

/** what can be looked up: an id (`1`, `#1`) or an ENS name */
export const isFindable = (text: string) => /^#?\d+$/.test(text) || /[^.]\.[^.]/.test(text);

/** a sprite by its id, or the one that is an ENS name's avatar */
export async function findToken(client: Client, address: Address, text: string): Promise<Token> {
	const id = /^#?\d+$/.test(text)
		? BigInt(text.replace('#', ''))
		: avatarSprite(text, await publicClient(mainnet).getEnsText({ name: normalize(text), key: 'avatar' }), client.chain.id);
	try {
		return await readToken(client, address, id);
	} catch (err) {
		throw /TokenDoesNotExist/.test(String(err)) ? new Error(`ENSprite #${id} doesn't exist`) : err;
	}
}

/** one of the ids 1 to `supply`, but not `last` unless it's the only one; `random` is from 0 up to 1 */
export function randomId(supply: bigint, last?: bigint, random = Math.random()): bigint {
	const others = last && last <= supply && supply > 1n;
	const id = BigInt(Math.floor(random * Number(others ? supply - 1n : supply))) + 1n;
	return others && id >= last ? id + 1n : id;
}

/** any sprite, another one than `last` */
export async function randomToken(client: Client, address: Address, last?: bigint): Promise<Token> {
	const supply = await client.readContract({ address, abi: ABI, functionName: 'totalSupply' });
	if (!supply) throw new Error('There are no sprites yet');
	return readToken(client, address, randomId(supply, last));
}

/** a chain by its name or id */
export function findChain(name: string): Chain {
	const key = name.toLowerCase().replace(/^mainnet$/, 'ethereum');
	const chain = CHAINS.find((c) => key === c.name.toLowerCase() || key === String(c.id));
	if (!chain) throw new Error(`ENSprite isn't on "${name}": try ${CHAINS.map((c) => c.name.toLowerCase()).join(' or ')}`);
	return chain;
}

/** a link to a sprite, after the site's address: `#1` on mainnet, `#sepolia/1` elsewhere */
export const linkTo = (chainId: number, id: bigint) =>
	chainId === mainnet.id ? `#${id}` : `#${CHAINS.find((c) => c.id === chainId)?.name.toLowerCase() ?? chainId}/${id}`;

/** what a link opens: `#[<chain>/]<id or ENS name>`, the chain by its name or id, mainnet if there's none */
export function parseLink(hash: string): { chain: Chain; text: string } {
	let link = hash.replace(/^#/, '');
	try {
		link = decodeURIComponent(link);
	} catch {}
	const [, name = 'ethereum', text] = /^(?:([^/]+)\/)?([^/]+)$/.exec(link) ?? [];
	if (!text || !isFindable(text)) throw new Error(`Not a link to a sprite: #${link}`);
	return { chain: findChain(name), text };
}
