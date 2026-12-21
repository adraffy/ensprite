// Sending transactions with the wallet: a log of every step, switching the wallet to the chain, and readable errors.

import type { Chain, EIP1193Provider } from 'viem';

/** a log line: its time, tone, text, and what follows the text (an address, a transaction) */
export type LogEntry = {
	t: number;
	kind: 'info' | 'ok' | 'warn' | 'error';
	text: string;
	address?: string;
	tx?: string;
	/** an amount (in the app's color) */
	amount?: string;
	/** plain text after everything else */
	after?: string;
	/** a line updated in place (eg. a countdown): a later entry with the same id replaces it */
	id?: string;
};
export type Log = (entry: Omit<LogEntry, 't'>) => void;

/** the wallet on the chain: switch to it (adding it when the wallet doesn't know it) */
export async function switchChain(provider: EIP1193Provider, chain: Chain, log: Log) {
	const chainId = `0x${chain.id.toString(16)}` as const;
	log({ kind: 'info', text: `Switching to ${chain.name}…` });
	try {
		await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] });
	} catch (err) {
		if ((err as { code?: number }).code !== 4902) throw err;
		log({ kind: 'info', text: `Adding ${chain.name} to the wallet…` });
		await provider.request({
			method: 'wallet_addEthereumChain',
			params: [
				{
					chainId,
					chainName: chain.name,
					nativeCurrency: chain.nativeCurrency,
					rpcUrls: [...chain.rpcUrls.default.http],
					blockExplorerUrls: chain.blockExplorers ? [chain.blockExplorers.default.url] : undefined,
				},
			],
		});
	}
	log({ kind: 'ok', text: `On ${chain.name} (${chain.id})` });
}

/** an error, readable: the wallet's message (eg. "User rejected the request"), else the revert */
export function errorMessage(err: unknown): string {
	const e = err as { shortMessage?: string; message?: string; code?: number };
	if (e?.code === 4001) return 'Rejected in the wallet';
	return e?.shortMessage ?? e?.message ?? String(err);
}
