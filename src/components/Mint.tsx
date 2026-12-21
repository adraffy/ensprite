// What will be minted, exactly as the contract draws it, what it costs, and the buttons to do it.

import { useState } from 'react';
import { SaveIcon, SparklesIcon, XIcon } from 'lucide-react';
import type { Address } from 'viem';
import { CopyButton } from '@/components/CopyButton';
import { CHECKER, SpriteImage } from '@/components/Pixels';
import { Panel } from '@/components/Row';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { encodedLength, MAX_COLORS, type Sprite } from '@/lib/codec';
import { type Action, gasFor } from '@/lib/gas';
import { avatarString } from '@/lib/nft';
import { type Fees, formatCost, formatGwei } from '@/lib/useFees';
import { cn } from '@/lib/utils';

export function Mint({
	sprite,
	action,
	fees,
	chainId,
	contract,
	account,
	ownedIds,
	target,
	busy,
	blocked,
	onTarget,
	onWrite,
}: {
	/** undefined: too many colors */
	sprite?: Sprite;
	action: Action;
	fees?: Fees;
	chainId: number;
	contract?: Address;
	account?: Address;
	ownedIds: bigint[];
	/** the owned sprite to redraw, or undefined to mint a new one */
	target?: bigint;
	busy: boolean;
	/** why it can't be sent now */
	blocked?: string;
	onTarget: (id: bigint | undefined) => void;
	/** `to`: who gets a new one, if not you */
	onWrite: (to: string) => void;
}) {
	/** who gets it, undefined: you. Closing the field forgets it, so it's never sent to someone you don't see here */
	const [to, setTo] = useState<string>();
	const isNew = target === undefined;
	const hint = blocked ?? (!account && contract ? 'Connect a wallet to mint.' : isNew && to === '' ? 'Who is it for?' : undefined);
	const length = sprite && encodedLength(sprite);
	const gas = length && gasFor(action, length);
	return (
		<Panel title={target === undefined ? 'Mint' : `Redraw #${target}`} icon={<SparklesIcon />} tone="norm">
			<div className="grid gap-3 px-3 pt-2 pb-3">
				{sprite ? (
					<div className="flex items-end justify-center gap-3" data-testid="preview">
						<span className={cn('block overflow-hidden rounded-md border', CHECKER)}>
							<SpriteImage sprite={sprite} className="size-36" alt="As the contract draws it" />
						</span>
						{/* avatars are mostly shown round and small */}
						{['size-16', 'size-10', 'size-6'].map((c) => (
							<SpriteImage key={c} sprite={sprite} className={cn('rounded-full bg-muted', c)} />
						))}
					</div>
				) : (
					<p className="py-6 text-center text-sm text-red-700 dark:text-red-400">Too many colors: at most {MAX_COLORS} can be stored.</p>
				)}
				{sprite && gas && (
					<p className="text-center text-sm" data-testid="estimate" title={`${gas.toLocaleString()} gas${fees ? ` at ${formatGwei(fees.gasPrice)}` : ''}, estimated here`}>
						<span className="text-lg font-semibold">≈ {formatCost(gas, fees)}</span>
						<span className="block text-xs text-muted-foreground">
							{length} bytes, {Math.round(gas / 1000)}k gas{fees ? ` at ${formatGwei(fees.gasPrice)}` : ''}
						</span>
					</p>
				)}
				{account && contract && (
					<div className="grid gap-2 text-sm empty:hidden">
						{ownedIds.length > 0 && (
							<div className="flex items-center gap-2">
								<span className="w-12 text-muted-foreground">Save</span>
								<Select value={target === undefined ? 'new' : String(target)} onValueChange={(v) => onTarget(v === 'new' ? undefined : BigInt(v))} disabled={busy}>
									<SelectTrigger size="sm" className="flex-1 bg-background" aria-label="Save as">
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="new">As a new sprite</SelectItem>
										{ownedIds.map((id) => (
											<SelectItem key={String(id)} value={String(id)}>
												Over ENSprite #{String(id)}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>
						)}
						{isNew && to !== undefined && (
							<div className="flex items-center gap-2" title="For a name's avatar to count as verified, the address the name points to must own the sprite">
								<span className="w-12 text-muted-foreground">To</span>
								<Input
									autoFocus
									className="h-7 flex-1 bg-background"
									aria-label="Mint to"
									placeholder="Address or ENS name"
									value={to}
									onChange={(e) => setTo(e.target.value.trim())}
									onKeyDown={(e) => e.key === 'Escape' && setTo(undefined)}
									disabled={busy}
								/>
								<Button variant="ghost" size="icon-xs" title="Mint to yourself" aria-label="Mint to yourself" onClick={() => setTo(undefined)} disabled={busy}>
									<XIcon />
								</Button>
							</div>
						)}
					</div>
				)}
				<Button className="bg-ens-blue text-white hover:bg-ens-blue/85" size="lg" disabled={!sprite || !account || !contract || busy || !!hint} onClick={() => onWrite(to ?? '')} data-testid="write">
					{busy ? <Spinner /> : target === undefined ? <SparklesIcon /> : <SaveIcon />}
					{target === undefined ? 'Mint' : `Save over #${target}`}
				</Button>
				{hint && <p className="text-center text-xs text-muted-foreground">{hint}</p>}
				{account && contract && isNew && to === undefined && (
					<button
						type="button"
						className="justify-self-center text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline disabled:pointer-events-none disabled:opacity-50"
						onClick={() => setTo('')}
						disabled={busy}
					>
						Mint to someone else
					</button>
				)}
				{target !== undefined && contract && (
					<div className="grid gap-1 rounded-md border bg-background p-2 text-xs">
						<span className="flex items-center justify-between text-muted-foreground">
							Avatar record of #{String(target)}
							<CopyButton bare value={avatarString(chainId, contract, target)} label="avatar string" />
						</span>
						<code className="break-all">{avatarString(chainId, contract, target)}</code>
					</div>
				)}
			</div>
		</Panel>
	);
}
