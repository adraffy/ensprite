// What's remembered between visits: the network and the wallet.

import { useCallback, useState } from 'react';
import type { WalletSaved } from './useWalletConnection';

const KEY = 'ensprite.settings';

export type Saved = WalletSaved & { chainId?: number };

function read(): Saved {
	try {
		return (JSON.parse(localStorage.getItem(KEY) ?? '{}') as Saved) ?? {};
	} catch {
		return {};
	}
}

export function useSaved(): [Saved, (patch: Partial<Saved>) => void] {
	const [saved, setSaved] = useState(read);
	const patch = useCallback((patch: Partial<Saved>) => {
		setSaved((s) => {
			const next = { ...s, ...patch };
			try {
				localStorage.setItem(KEY, JSON.stringify(next));
			} catch {}
			return next;
		});
	}, []);
	return [saved, patch];
}
