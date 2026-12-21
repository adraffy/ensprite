// The wallet: which EIP-6963 wallet, its account, connect and disconnect. WalletBox shows it.

import { useEffect, useState } from 'react';
import { getAddress, type Address as AddressT } from 'viem';
import { useWallets, type Wallet } from '@/lib/wallets';

/** what's remembered about the wallet: which one (its rdns), and Disconnect (the wallet may still say it's connected) */
export type WalletSaved = { wallet?: string; disconnected?: boolean };

export type WalletConnection = {
	wallets: Wallet[];
	wallet?: Wallet;
	/** the account, unless you disconnected */
	account?: AddressT;
	connect: () => Promise<void>;
	disconnect: () => void;
	pick: (rdns: string) => void;
};

/** the wallet and its account; `onError` hears a failed connect */
export function useWalletConnection(saved: WalletSaved, set: (patch: WalletSaved) => void, onError: (err: unknown) => void): WalletConnection {
	const wallets = useWallets();
	const wallet = wallets.find((w) => w.info.rdns === saved.wallet) ?? (wallets.length === 1 ? wallets[0] : undefined);
	const [walletAccount, setAccount] = useState<AddressT>();
	// the wallet's account (already connected, or as it changes)
	useEffect(() => {
		if (!wallet) return;
		const { provider } = wallet;
		const onAccounts = (list: readonly string[]) => setAccount(list[0] ? getAddress(list[0]) : undefined);
		provider.request({ method: 'eth_accounts' }).then(onAccounts, () => {});
		provider.on('accountsChanged', onAccounts);
		return () => provider.removeListener('accountsChanged', onAccounts);
	}, [wallet]);
	return {
		wallets,
		wallet,
		account: saved.disconnected ? undefined : walletAccount,
		async connect() {
			if (!wallet) return;
			try {
				const list = await wallet.provider.request({ method: 'eth_requestAccounts' });
				setAccount(list[0] ? getAddress(list[0]) : undefined);
				set({ disconnected: false });
			} catch (err) {
				onError(err);
			}
		},
		disconnect() {
			set({ disconnected: true });
			// ask the wallet to forget this site too, where it can (MetaMask); else it's just forgotten here
			wallet?.provider.request({ method: 'wallet_revokePermissions', params: [{ eth_accounts: {} }] } as never).catch(() => {});
		},
		pick: (rdns) => set({ wallet: rdns }),
	};
}
