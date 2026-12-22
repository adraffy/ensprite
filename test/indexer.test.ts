import { afterAll, beforeAll, expect, test } from 'bun:test';
import { inflateSync } from 'node:zlib';
import { toHex } from 'viem';
import { account, launch } from '../scripts/chain';
import { sample } from '../scripts/fixtures';
import { index, openDB } from '../scripts/indexer';
import { rgbaToPNG, spriteToPNG } from '../scripts/png';
import { fromSprite, toRGBA } from '../src/lib/bitmap';
import { decode, encode, type Sprite } from '../src/lib/codec';
import { ABI, type Client } from '../src/lib/nft';

/** the RGBA of a PNG like the ones made here */
function readPNG(png: Buffer): { width: number; height: number; rgba: number[] } {
	const chunks: Record<string, Buffer> = {};
	for (let i = 8; i < png.length; i += png.readUInt32BE(i) + 12) chunks[png.toString('latin1', i + 4, i + 8)] = png.subarray(i + 8, i + 8 + png.readUInt32BE(i));
	const { IHDR, PLTE, tRNS, IDAT } = chunks;
	const [width, height, depth, type] = [IHDR.readUInt32BE(0), IHDR.readUInt32BE(4), IHDR[8], IHDR[9]];
	const rows = inflateSync(IDAT);
	const stride = Math.ceil((width * depth * (type === 6 ? 4 : 1)) / 8) + 1;
	const rgba: number[] = [];
	for (let y = 0; y < height; y++) {
		const row = rows.subarray(y * stride, (y + 1) * stride);
		if (row[0] === 2) for (let i = 1; i < stride; i++) row[i] += rows[(y - 1) * stride + i];
		if (type === 6) rgba.push(...row.subarray(1));
		else
			for (let x = 0; x < width; x++) {
				const color = (row[1 + ((x * depth) >> 3)] >> (8 - depth - ((x * depth) & 7))) & ((1 << depth) - 1);
				rgba.push(...(tRNS && !color ? [0, 0, 0, 0] : [...PLTE.subarray(color * 3, color * 3 + 3), 255]));
			}
	}
	return { width, height, rgba };
}

test('sprites as PNGs', async () => {
	for (const size of [1, 7, 24, 64])
		for (const colors of [1, 2, 3, 5, 16, 17, 64])
			for (const clear of [false, true]) {
				const sprite = sample('noise', size, colors, clear);
				const rgba = [...toRGBA(fromSprite(sprite))];
				const png = spriteToPNG(sprite);
				expect(readPNG(png)).toEqual({ width: size, height: size, rgba });
				expect(await new Bun.Image(png).metadata()).toEqual({ width: size, height: size, format: 'png' });
				expect(readPNG(rgbaToPNG(size, size, Buffer.from(rgba)))).toEqual({ width: size, height: size, rgba });
			}
});

test('the same drawing is the same PNG', () => {
	const red: [number, number, number] = [255, 0, 0];
	const blue: [number, number, number] = [0, 0, 255];
	const png = (palette: Sprite['palette'], pixels: number[]) => spriteToPNG({ size: 2, palette, pixels }).toString('hex');
	expect(png([red, blue], [0, 1, 1, 0])).toBe(png([blue, red], [1, 0, 0, 1]));
	// (a color that isn't used)
	expect(png([red, blue], [0, 1, 1, 0])).toBe(png([null, blue, red], [2, 1, 1, 2]));
	expect(png([red, blue], [0, 1, 1, 0])).not.toBe(png([null, blue], [0, 1, 1, 0]));
});

let chain: Awaited<ReturnType<typeof launch>>;
beforeAll(async () => {
	chain = await launch(18547);
});
afterAll(() => chain?.anvil.kill());

test('index, then catch up', async () => {
	const { client, address, wallet } = chain;
	const [alice, bob] = [wallet(1), wallet(2)];
	const db = openDB(':memory:');
	const run = () => index(db, client as unknown as Client, address);
	const row = (id: number) => db.query<{ owner: string; size: number; colors: number; data: Uint8Array; png: Uint8Array }, [number]>('SELECT * FROM sprites WHERE id = ?').get(id)!;
	const count = () => db.query<{ n: number }, []>('SELECT COUNT(*) n FROM sprites').get()!.n;
	const mint = (sprite: Sprite) => alice.writeContract({ address, abi: ABI, functionName: 'mint', args: [account(1).address, toHex(encode(sprite))] });

	expect(await run()).toEqual({ supply: 0, added: 0, redrawn: 0 });
	// more than are read in one call
	const sprites = Array.from({ length: 27 }, (_, i) => sample('blob', 8 + i, 2 + i, i % 2 === 0));
	for (const sprite of sprites) await mint(sprite);
	expect(await run()).toEqual({ supply: 27, added: 27, redrawn: 0 });
	for (const [i, sprite] of sprites.entries()) {
		const { owner, size, colors, data, png } = row(i + 1);
		expect([owner, size, colors]).toEqual([account(1).address, sprite.size, sprite.palette.filter(Boolean).length]);
		expect(decode(data)).toEqual(sprite);
		expect(Buffer.compare(png, spriteToPNG(sprite))).toBe(0);
	}

	expect(await run()).toEqual({ supply: 27, added: 0, redrawn: 0 });
	const redrawn = sample('stripes', 16, 3, false);
	await alice.writeContract({ address, abi: ABI, functionName: 'update', args: [26n, toHex(encode(redrawn))] });
	await alice.sendTransaction({ to: address, data: `0x23b872dd${[account(1).address, account(2).address, toHex(27)].map((v) => v.slice(2).padStart(64, '0')).join('')}` });
	await bob.writeContract({ address, abi: ABI, functionName: 'mint', args: [account(2).address, toHex(encode(redrawn))] });
	expect(await run()).toEqual({ supply: 28, added: 1, redrawn: 1 });
	expect(decode(row(26).data)).toEqual(redrawn);
	expect(row(27).owner).toBe(account(2).address);
	expect(row(28).png).toEqual(row(26).png);
	expect(count()).toBe(28);
}, 30_000);
