// The sprites an account has, read again when asked (after minting).

import { useCallback, useEffect, useState } from 'react';
import type { Address } from 'viem';
import { type Client, readOwned, type Token } from './nft';
import { errorMessage } from './tx';

export type Owned = { tokens?: Token[]; error?: string; refresh: () => void };

export function useOwned(client: Client, contract: Address | undefined, account: Address | undefined): Owned {
	const key = `${client.chain.id} ${contract} ${account}`;
	const [state, setState] = useState<{ key?: string; tokens?: Token[]; error?: string }>({});
	const [count, setCount] = useState(0);
	useEffect(() => {
		if (!contract || !account) return;
		let stopped = false;
		readOwned(client, contract, account).then(
			(tokens) => !stopped && setState({ key, tokens }),
			(err: unknown) => !stopped && setState({ key, error: errorMessage(err) }),
		);
		return () => {
			stopped = true;
		};
	}, [client, contract, account, key, count]);
	const refresh = useCallback(() => setCount((n) => n + 1), []);
	// (another account's list isn't this one's)
	return { ...(state.key === key ? { tokens: state.tokens, error: state.error } : {}), refresh };
}
