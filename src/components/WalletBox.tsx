// The wallet: pick an EIP-6963 wallet and connect; once connected, a centered box with the
// wallet, the account (copy) and Disconnect.

import { PlugIcon, UnplugIcon } from 'lucide-react';
import { Address } from '@/components/Address';
import { CopyButton } from '@/components/CopyButton';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { WalletConnection } from '@/lib/useWalletConnection';
import { cn } from '@/lib/utils';

/** the wallet: a select when there are several, else its icon and name (in the connected box: borderless, the box is its border) */
function WalletPicker({ w, boxed, busy }: { w: WalletConnection; boxed?: boolean; busy?: boolean }) {
	const { wallets, wallet } = w;
	if (wallets.length > 1) {
		return (
			<Select value={wallet?.info.rdns ?? ''} onValueChange={w.pick} disabled={busy}>
				<SelectTrigger
					size={boxed ? 'sm' : 'default'}
					className={cn(
						boxed
							? 'h-7 gap-1.5 border-0 bg-transparent px-1.5 font-medium shadow-none hover:bg-muted dark:bg-transparent dark:hover:bg-muted'
							: // beside Connect: its size (lg, h-9)
								'min-w-44 bg-background pl-3 data-[size=default]:h-9',
					)}
					aria-label="Wallet"
				>
					<SelectValue placeholder="Choose a wallet" />
				</SelectTrigger>
				<SelectContent>
					{wallets.map((x) => (
						<SelectItem key={x.info.uuid} value={x.info.rdns}>
							<img src={x.info.icon} alt="" className="size-4" /> {x.info.name}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		);
	}
	return wallet ? (
		<span className="flex items-center gap-1.5 text-sm font-medium">
			<img src={wallet.info.icon} alt="" className="size-4" /> {wallet.info.name}
		</span>
	) : null;
}

/** disconnected: a centered chooser and Connect (no wallet: a note, `purpose` saying what one is for); connected: the box */
export function WalletBox({ w, chainId, busy, purpose }: { w: WalletConnection; chainId: number; busy?: boolean; purpose: string }) {
	if (!w.wallets.length) {
		return <p className="text-center text-sm text-muted-foreground">No wallet found: install one (eg. Ambire, MetaMask) to {purpose}.</p>;
	}
	if (!w.account) {
		return (
			<div className="flex flex-wrap items-center justify-center gap-3 py-2">
				<WalletPicker w={w} busy={busy} />
				<Button variant="outline" size="lg" className="bg-background" disabled={!w.wallet || busy} onClick={() => void w.connect()}>
					<PlugIcon /> Connect
				</Button>
			</div>
		);
	}
	return (
		<div className="mx-auto flex max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-lg border bg-card px-3 py-1.5 shadow-xs">
			<WalletPicker w={w} boxed busy={busy} />
			<Address address={w.account} chainId={chainId} />
			<CopyButton bare value={w.account} label="address" />
			<Button variant="ghost" size="xs" className="text-muted-foreground" disabled={busy} onClick={w.disconnect} title="Disconnect the wallet">
				<UnplugIcon /> Disconnect
			</Button>
		</div>
	);
}
