// The connected address's primary name, once it's needed, and again when asked (after changing its avatar).

import { useCallback, useEffect, useState } from 'react';
import type { Address } from 'viem';
import type { Client } from './nft';
import { type Primary, readPrimary } from './primary';
import { errorMessage } from './tx';

/** `primary` is null if there isn't one, undefined until it's known */
export type Named = { primary?: Primary | null; error?: string; refresh: () => void };

export function usePrimary(client: Client, account: Address | undefined, needed: boolean): Named {
	const key = `${client.chain.id} ${account}`;
	const [state, setState] = useState<{ key?: string; primary?: Primary | null; error?: string }>({});
	const [count, setCount] = useState(0);
	useEffect(() => {
		if (!needed || !account) return;
		let stopped = false;
		readPrimary(client, account).then(
			(primary) => !stopped && setState({ key, primary: primary ?? null }),
			(err: unknown) => !stopped && setState({ key, error: errorMessage(err) }),
		);
		return () => {
			stopped = true;
		};
	}, [client, account, key, needed, count]);
	const refresh = useCallback(() => setCount((n) => n + 1), []);
	return { ...(state.key === key ? { primary: state.primary, error: state.error } : {}), refresh };
}
