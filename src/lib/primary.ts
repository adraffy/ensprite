// The primary name of the connected address, and setting its avatar: on ENSv1's resolvers, and on v2's.

import { type Address, createWalletClient, custom, type EIP1193Provider, type Hex, namehash, parseAbi, toHex, zeroAddress } from 'viem';
import { normalize, packetToBytes } from 'viem/ens';
import type { Client } from './nft';

const UR_ABI = parseAbi([
	'function reverseWithGateways(bytes lookupAddress, uint256 coinType, string[] gateways) view returns (string primary, address resolver, address reverseResolver)',
	'error ResolverNotFound(bytes name)',
	'error ResolverNotContract(bytes name, address resolver)',
	'error ReverseAddressMismatch(string primary, bytes primaryAddress)',
	'error UnsupportedResolverProfile(bytes4 selector)',
	'error ResolverError(bytes errorData)',
	'error HttpError(uint16 status, string message)',
]);
const RESOLVER_ABI = parseAbi([
	'function supportsInterface(bytes4 id) view returns (bool)',
	'function getResolver(bytes name) view returns (address resolver, bool offchain)',
]);
/** by node: ens-contracts' TextResolver */
const NODE_ABI = parseAbi(['function setText(bytes32 node, string key, string value)']);
/** by DNS-encoded name: contracts-v2's ITextSetter */
const NAME_ABI = parseAbi(['function setText(bytes name, string key, string value)']);

/** ICompositeResolver: it calls other resolvers, eg. v2's for the names that are still on v1 */
const COMPOSITE: Hex = '0xeea330f9';
/** ITextSetter */
const TEXT_SETTER: Hex = '0xc7279f88';
/** the coin type of an Ethereum address */
const ETH = 60n;

export type Primary = {
	name: string;
	/** what the UniversalResolver asks */
	resolver: Address;
	/** the record as it is, '' if there's none */
	avatar: string;
};

/** the name an address goes by, if it has one that points back to it; undefined on a chain without ENS */
export async function readPrimary(client: Client, account: Address): Promise<Primary | undefined> {
	const address = client.chain.contracts?.ensUniversalResolver?.address;
	if (!address) return;
	let name: string, resolver: Address;
	try {
		// (asks the gateways from here, not through ENS's)
		[name, resolver] = await client.readContract({ address, abi: UR_ABI, functionName: 'reverseWithGateways', args: [account, ETH, ['x-batch-gateway:true']] });
	} catch (err) {
		if (/ResolverNotFound|ResolverNotContract|ReverseAddressMismatch|UnsupportedResolverProfile/.test(String(err))) return;
		throw err;
	}
	// one that isn't normalized isn't the name it looks like
	if (!name || normalize(name) !== name) return;
	return { name, resolver, avatar: (await client.getEnsText({ name, key: 'avatar' })) ?? '' };
}

type Reader = Pick<Client, 'readContract'>;

const supports = (client: Reader, address: Address, id: Hex) =>
	client.readContract({ address, abi: RESOLVER_ABI, functionName: 'supportsInterface', args: [id] }).catch((err: unknown) => {
		// (older than ERC-165, but not when it couldn't be asked)
		if (/revert|returned no data/i.test(String(err))) return false;
		throw err;
	});

/** the resolver that holds a name's records, through the ones that only call others, and whether it's set by name (v2) or by node (v1) */
export async function recordResolver(client: Reader, name: string, resolver: Address): Promise<{ address: Address; byName: boolean }> {
	const dns = toHex(packetToBytes(name));
	let address = resolver;
	for (let i = 0; i < 8; i++) {
		if (!(await supports(client, address, COMPOSITE))) return { address, byName: await supports(client, address, TEXT_SETTER) };
		const [next, offchain] = await client.readContract({ address, abi: RESOLVER_ABI, functionName: 'getResolver', args: [dns] });
		if (next === zeroAddress) throw new Error(`${name} has no resolver`);
		if (offchain) throw new Error(`${name}'s records are offchain: change its avatar where you got the name`);
		address = next;
	}
	throw new Error(`${name}'s resolver goes around in circles`);
}

/** set a name's avatar record; `onHash` hears the transaction as soon as it's sent */
export async function writeAvatar(
	{ client, provider, account }: { client: Client; provider: EIP1193Provider; account: Address },
	{ name, resolver }: Primary,
	avatar: string,
	onAsk: () => void,
	onHash: (hash: Hex) => void,
) {
	const { address, byName } = await recordResolver(client, name, resolver);
	const wallet = createWalletClient({ account, chain: client.chain, transport: custom(provider) });
	const common = { address, account, functionName: 'setText' } as const;
	const v1 = { ...common, abi: NODE_ABI, args: [namehash(name), 'avatar', avatar] } as const;
	const v2 = { ...common, abi: NAME_ABI, args: [toHex(packetToBytes(name)), 'avatar', avatar] } as const;
	// simulated first: a readable reason instead of a failed transaction
	try {
		await (byName ? client.simulateContract(v2) : client.simulateContract(v1));
	} catch (err) {
		if (/revert|returned no data/i.test(String(err))) throw new Error(`${name}'s resolver doesn't let this address change its avatar`, { cause: err });
		throw err;
	}
	onAsk();
	const hash = await (byName ? wallet.writeContract({ ...v2, chain: client.chain }) : wallet.writeContract({ ...v1, chain: client.chain }));
	onHash(hash);
	const receipt = await client.waitForTransactionReceipt({ hash });
	if (receipt.status !== 'success') throw new Error('The transaction failed');
	// a resolver can take it without storing it (and not every RPC has the block already: then it's taken to be there)
	const stored = await client.getEnsText({ name, key: 'avatar', blockNumber: receipt.blockNumber }).catch(() => avatar);
	if (stored !== avatar) throw new Error(`The transaction went through, but ${name}'s avatar is still something else`);
}
