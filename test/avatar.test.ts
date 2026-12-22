import { expect, test } from 'bun:test';
import { mainnet, sepolia } from 'viem/chains';
import { avatarSprite, avatarString, isFindable, linkTo, parseLink, randomId } from '../src/lib/nft';

const HERE = '0x5FbDB2315678afecb367f032d93F642f64180aa3';
const contracts = (chainId: number) => (chainId === mainnet.id || chainId === sepolia.id ? HERE : undefined);
const find = (avatar: string | null) => avatarSprite('a.eth', avatar, mainnet.id, contracts);

test("a name's avatar: the sprite, or what it is instead", () => {
	expect(find(avatarString(mainnet.id, HERE, 12n))).toBe(12n);
	expect(find(`eip155:1/erc721:${HERE.toLowerCase()}/3`)).toBe(3n);
	for (const none of [null, '']) expect(() => find(none)).toThrow('a.eth has no avatar');
	expect(() => find(avatarString(sepolia.id, HERE, 5n))).toThrow("a.eth's avatar is ENSprite #5 on Sepolia: switch the network to see it");
	for (const other of [
		'https://example.com/a.png',
		'data:image/svg+xml;base64,PHN2Zz4=',
		'eip155:1/erc721:0xbc4ca0eda7647a8ab7c2061c2e118a18a936f13d/0',
		`eip155:1/erc1155:${HERE}/1`,
		`eip155:10/erc721:${HERE}/1`,
		`eip155:1/erc721:${HERE}/`,
	])
		expect(() => find(other)).toThrow("a.eth's avatar isn't an ENSprite");
});

test('what can be looked up', () => {
	for (const yes of ['1', '#12', 'raffy.eth', 'a.b.c', '1.eth']) expect(isFindable(yes)).toBe(true);
	for (const no of ['', '#', 'raffy', 'raffy.', '.eth', '0x12']) expect(isFindable(no)).toBe(false);
});

test('a random id: any of them, but not the same twice', () => {
	const ids = (supply: bigint, last?: bigint) => [0, 0.2, 0.4, 0.6, 0.8, 0.999].map((r) => Number(randomId(supply, last, r)));
	expect(ids(6n)).toEqual([1, 2, 3, 4, 5, 6]);
	expect(new Set(ids(4n, 1n))).toEqual(new Set([2, 3, 4]));
	expect(new Set(ids(4n, 3n))).toEqual(new Set([1, 2, 4]));
	expect(new Set(ids(4n, 4n))).toEqual(new Set([1, 2, 3]));
	expect(new Set(ids(2n, 2n))).toEqual(new Set([1]));
	expect(new Set(ids(1n, 1n))).toEqual(new Set([1]));
	// from another chain, with more
	expect(ids(6n, 9n)).toEqual([1, 2, 3, 4, 5, 6]);
});

test('links', () => {
	const read = (hash: string) => {
		const { chain, text } = parseLink(hash);
		return [chain.id, text];
	};
	for (const { id } of [mainnet, sepolia]) expect(read(linkTo(id, 12n))).toEqual([id, '12']);
	expect(linkTo(mainnet.id, 1n)).toBe('#1');
	expect(linkTo(sepolia.id, 3n)).toBe('#sepolia/3');
	expect(read('#nick.eth')).toEqual([mainnet.id, 'nick.eth']);
	for (const chain of ['ethereum', 'mainnet', 'Ethereum', '1']) expect(read(`#${chain}/nick.eth`)).toEqual([1, 'nick.eth']);
	expect(read(`#sepolia/${encodeURIComponent('🦊.eth')}`)).toEqual([sepolia.id, '🦊.eth']);
	expect(() => read('#base/1')).toThrow('ENSprite isn\'t on "base": try');
	for (const no of ['#', '#sepolia', '#sepolia/', '#sepolia/nick', '#sepolia/1/2', '#%/%']) expect(() => read(no)).toThrow('Not a link to a sprite');
});
