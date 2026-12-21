// The gas price: one request a minute, none while the page is hidden. And ETH's in dollars (Chainlink, on mainnet): one an
// hour, remembered between visits.

import { useEffect, useMemo, useState } from 'react';
import { type Chain, formatEther, parseAbi } from 'viem';
import { mainnet } from 'viem/chains';
import { publicClient } from './nft';

const REFRESH = 60_000;
const ETH_USD = { address: '0x5f4eC3Df9cbd43714FE2740f5E3616155c5b8419', abi: parseAbi(['function latestAnswer() view returns (int256)']), functionName: 'latestAnswer' } as const;

export type Fees = { chainId: number; gasPrice: bigint; /** dollars per ETH, mainnet's on every chain */ usd?: number };

const RATE_KEY = 'ensprite.usd';
const RATE_REFRESH = 3_600_000;

type Rate = { usd: number; t: number };

function savedRate(): Rate | undefined {
	try {
		const rate = JSON.parse(localStorage.getItem(RATE_KEY) ?? 'null') as Rate | null;
		return rate && rate.usd > 0 && rate.t <= Date.now() ? rate : undefined;
	} catch {
		return undefined;
	}
}

let asking: Promise<number | undefined> | undefined;

/** dollars per ETH: the remembered rate for an hour, and after that if there's no answer */
function readRate(): Promise<number | undefined> {
	const saved = savedRate();
	if (saved && Date.now() - saved.t < RATE_REFRESH) return Promise.resolve(saved.usd);
	asking ??= publicClient(mainnet)
		.readContract(ETH_USD)
		.then(
			(answer) => {
				const usd = Number(answer) / 1e8;
				try {
					localStorage.setItem(RATE_KEY, JSON.stringify({ usd, t: Date.now() } satisfies Rate));
				} catch {}
				return usd;
			},
			() => saved?.usd,
		)
		.finally(() => (asking = undefined));
	return asking;
}

export function useFees(chain: Chain): Fees | undefined {
	const [fees, setFees] = useState<Omit<Fees, 'usd'>>();
	const [usd, setUsd] = useState(() => savedRate()?.usd);
	useEffect(() => {
		const client = publicClient(chain);
		let last = 0;
		let stopped = false;
		const refresh = async () => {
			if (document.hidden || Date.now() - last < REFRESH) return;
			last = Date.now();
			void readRate().then((usd) => !stopped && setUsd(usd));
			try {
				const gasPrice = await client.getGasPrice();
				if (!stopped) setFees({ chainId: chain.id, gasPrice });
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
	return useMemo(() => (fees?.chainId === chain.id ? { ...fees, usd } : undefined), [fees, usd, chain]);
}

// ---- showing them

/** what costs are shown in */
export type CostUnit = 'usd' | 'eth';

/** the unit asked for, or the closest that's known by now */
export const knownUnit = (unit: CostUnit, fees: Fees | undefined): CostUnit | 'gas' => (!fees ? 'gas' : unit === 'usd' && !fees.usd ? 'eth' : unit);

const short = (n: number) => (n >= 100 ? n.toFixed(0) : n >= 1 ? n.toFixed(2) : n ? n.toPrecision(2) : '0');

export const formatGwei = (wei: bigint) => `${short(Number(wei) / 1e9)} gwei`;

export const formatGas = (gas: number) => `${Math.round(gas / 1000)}k`;

const inETH = (gas: number, { gasPrice }: Fees) => Number(formatEther(BigInt(Math.round(gas)) * gasPrice));

/** whole cents, eg. `<1¢`, `36¢`, `$1.40`, `$120` */
export function formatDollars(usd: number): string {
	if (usd < 0.01) return '<1¢';
	if (usd < 0.995) return `${Math.round(usd * 100)}¢`;
	return `$${usd.toFixed(usd < 100 ? 2 : 0)}`;
}

/** 4 decimals, eg. `<0.0001`, `0.0002` */
export const formatETH = (eth: number) => (eth < 0.0001 ? '<0.0001' : eth.toFixed(4));

/** what that much gas costs, eg. `36¢`, `0.0002 ETH`; `bare`: without `ETH` or `gas` (cents and dollars show anyway) */
export function formatCost(gas: number, unit: CostUnit, fees: Fees | undefined, bare = false): string {
	const known = knownUnit(unit, fees);
	if (known === 'gas') return formatGas(gas) + (bare ? '' : ' gas');
	const eth = inETH(gas, fees!);
	return known === 'usd' ? formatDollars(eth * fees!.usd!) : formatETH(eth) + (bare ? '' : ' ETH');
}
