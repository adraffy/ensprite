// The gas price, and ETH's in dollars (Chainlink, mainnet only): one request a minute, and none while the page is hidden.

import { useEffect, useState } from 'react';
import { type Chain, formatEther, parseAbi } from 'viem';
import { mainnet } from 'viem/chains';
import { publicClient } from './nft';

const REFRESH = 60_000;
const ETH_USD = { address: '0x5f4eC3Df9cbd43714FE2740f5E3616155c5b8419', abi: parseAbi(['function latestAnswer() view returns (int256)']), functionName: 'latestAnswer' } as const;

export type Fees = { chainId: number; gasPrice: bigint; /** dollars per ETH */ usd?: number };

export function useFees(chain: Chain): Fees | undefined {
	const [fees, setFees] = useState<Fees>();
	useEffect(() => {
		const client = publicClient(chain);
		let last = 0;
		let stopped = false;
		const refresh = async () => {
			if (document.hidden || Date.now() - last < REFRESH) return;
			last = Date.now();
			try {
				// sent as one batch
				const [gasPrice, usd] = await Promise.all([
					client.getGasPrice(),
					chain.id === mainnet.id ? client.readContract(ETH_USD).then((v) => Number(v) / 1e8, () => undefined) : undefined,
				]);
				if (!stopped) setFees({ chainId: chain.id, gasPrice, usd });
			} catch {
				// keep the last one
			}
		};
		void refresh();
		const timer = setInterval(refresh, REFRESH);
		document.addEventListener('visibilitychange', refresh);
		return () => {
			stopped = true;
			clearInterval(timer);
			document.removeEventListener('visibilitychange', refresh);
		};
	}, [chain]);
	return fees?.chainId === chain.id ? fees : undefined;
}

const short = (n: number) => (n >= 100 ? n.toFixed(0) : n >= 1 ? n.toFixed(2) : n ? n.toPrecision(2) : '0');

export const formatGwei = (wei: bigint) => `${short(Number(wei) / 1e9)} gwei`;

/** what that much gas costs: dollars, else ETH, else (no gas price yet) just the gas */
export function formatCost(gas: number, fees: Fees | undefined): string {
	if (!fees) return `${Math.round(gas / 1000)}k gas`;
	const eth = Number(formatEther(BigInt(Math.round(gas)) * fees.gasPrice));
	if (fees.usd === undefined) return `${eth.toFixed(6)} ETH`;
	const usd = eth * fees.usd;
	return usd < 1 ? `${(usd * 100).toPrecision(2)}¢` : `$${usd.toFixed(2)}`;
}
