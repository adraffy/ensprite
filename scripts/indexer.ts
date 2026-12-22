// Copies every sprite from the chain to a SQLite file: who owns it, its encoded bytes, and the image as a small PNG.
// Run it again to catch up: only new and redrawn ones are decoded. `bun run index [chain]`

import { Database } from 'bun:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { type Address, type Hex, hexToBytes } from 'viem';
import { decode } from '../src/lib/codec';
import { ABI, type Client, contractOn, findChain, publicClient } from '../src/lib/nft';
import { spriteToPNG } from './png';

export const DB = 'data/sprites.sqlite';

export function openDB(path = DB): Database {
	if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
	const db = new Database(path, { strict: true });
	db.run(`CREATE TABLE IF NOT EXISTS sprites (
		chain INTEGER NOT NULL,
		id INTEGER NOT NULL,
		owner TEXT NOT NULL,
		size INTEGER NOT NULL,
		colors INTEGER NOT NULL, -- not counting transparent
		data BLOB NOT NULL, -- as the contract stores it: docs/format.md
		png BLOB NOT NULL, -- a pixel each; the same drawing is always the same bytes
		PRIMARY KEY (chain, id)
	)`);
	return db;
}

/** all of the chain's sprites, as they are in one block */
export async function index(db: Database, client: Client, address: Address, onProgress?: (done: number, supply: number) => void) {
	const { chain } = client;
	const contract = { address, abi: ABI } as const;
	const blockNumber = await client.getBlockNumber({ cacheTime: 0 });
	const supply = Number(await client.readContract({ ...contract, functionName: 'totalSupply', blockNumber }));
	const known = db.query<{ data: Uint8Array }, [number, number]>('SELECT data FROM sprites WHERE chain = ? AND id = ?');
	const move = db.query('UPDATE sprites SET owner = ? WHERE chain = ? AND id = ?');
	const save = db.query('INSERT OR REPLACE INTO sprites (chain, id, owner, size, colors, data, png) VALUES (?, ?, ?, ?, ?, ?, ?)');
	const counts = { supply, added: 0, redrawn: 0 };
	// a call for many: one each is more than public RPCs allow. (without Multicall3, viem sends its code along, which leaves less room)
	const deployless = !chain.contracts?.multicall3;
	const page = deployless ? 25 : 400;
	for (let start = 1; start <= supply; start += page) {
		const ids = Array.from({ length: Math.min(page, supply - start + 1) }, (_, i) => start + i);
		const read = (functionName: 'ownerOf' | 'spriteOf') => ids.map((id) => ({ ...contract, functionName, args: [BigInt(id)] }) as const);
		const results = await client.multicall({ contracts: [...read('ownerOf'), ...read('spriteOf')], allowFailure: false, batchSize: 0, deployless, blockNumber });
		db.transaction(() => {
			for (const [i, id] of ids.entries()) {
				const owner = results[i];
				const data = hexToBytes(results[ids.length + i] as Hex);
				const before = known.get(chain.id, id);
				if (before && Buffer.compare(before.data, data) === 0) {
					move.run(owner, chain.id, id);
					continue;
				}
				const sprite = decode(data);
				save.run(chain.id, id, owner, sprite.size, sprite.palette.filter(Boolean).length, data, spriteToPNG(sprite));
				counts[before ? 'redrawn' : 'added']++;
			}
		})();
		onProgress?.(start + ids.length - 1, supply);
	}
	return counts;
}

if (import.meta.main) {
	const chain = findChain(process.argv[2] ?? 'ethereum');
	const db = openDB();
	const { supply, added, redrawn } = await index(db, publicClient(chain), contractOn(chain.id)!, (done, all) => {
		if (process.stdout.isTTY) process.stdout.write(`\r${done} of ${all}`);
	});
	if (process.stdout.isTTY) process.stdout.write('\r');
	console.log(`${DB} has ${supply} sprites on ${chain.name}: ${added} new, ${redrawn} redrawn`);
	db.close();
}
