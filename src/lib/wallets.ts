// EIP-6963 multi-injected-provider discovery (MetaMask, Ambire, Rabby, ...)

import { useSyncExternalStore } from 'react';
import type { EIP1193Provider } from 'viem';

export type WalletInfo = {
	uuid: string;
	name: string;
	icon: string;
	rdns: string;
};

export type Wallet = {
	info: WalletInfo;
	provider: EIP1193Provider;
};

type AnnounceEvent = CustomEvent<Wallet>;

let wallets: Wallet[] = [];
const listeners = new Set<() => void>();

function onAnnounce(event: Event) {
	const { info, provider } = (event as AnnounceEvent).detail;
	if (!info?.rdns || !provider) return;
	if (wallets.some((w) => w.info.uuid === info.uuid)) return;
	wallets = [...wallets.filter((w) => w.info.rdns !== info.rdns), { info, provider }];
	listeners.forEach((fn) => fn());
}

if (typeof window !== 'undefined') {
	window.addEventListener('eip6963:announceProvider', onAnnounce);
	window.dispatchEvent(new Event('eip6963:requestProvider'));
}

function subscribe(fn: () => void) {
	listeners.add(fn);
	return () => listeners.delete(fn);
}

export function useWallets(): Wallet[] {
	return useSyncExternalStore(subscribe, () => wallets);
}
