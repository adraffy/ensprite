// Only while developing: two of the local chain's (`bun run chain`) unlocked accounts, as EIP-6963 wallets that approve
// everything, to try minting without a real one.

const ICON = (color: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><path fill="${color}" d="M0 0h1v1H0z"/></svg>`)}`;

async function rpc(method: string, params: unknown = []) {
	const res = await fetch('http://127.0.0.1:8545', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
	const { result, error } = await res.json();
	if (error) throw Object.assign(new Error(error.message), error);
	return result;
}

function announce(index: number, name: string, color: string) {
	const provider = {
		async request({ method, params }: { method: string; params?: unknown }) {
			if (method === 'eth_requestAccounts' || method === 'eth_accounts') return rpc('eth_accounts').then((list: string[]) => [list[index]]);
			if (method.startsWith('wallet_')) return null;
			return rpc(method, params);
		},
		on() {},
		removeListener() {},
	};
	const detail = Object.freeze({ info: { uuid: `dev-${index}`, name, icon: ICON(color), rdns: `dev.anvil.${index}` }, provider });
	const send = () => window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail }));
	window.addEventListener('eip6963:requestProvider', send);
	send();
}

announce(1, 'Anvil Alice', '#f97316');
announce(2, 'Anvil Bob', '#8b5cf6');

export {};
