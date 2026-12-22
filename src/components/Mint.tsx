// What will be minted, exactly as the contract draws it, what it costs, and the buttons to do it.

import { useMemo, useState } from 'react';
import { ArrowRightIcon, CheckIcon, CircleUserRoundIcon, PlusIcon, SaveIcon, SendIcon, SparklesIcon, XIcon } from 'lucide-react';
import type { Address } from 'viem';
import { mainnet } from 'viem/chains';
import { CopyButton } from '@/components/CopyButton';
import { CHECKER, SpriteImage } from '@/components/Pixels';
import { Panel } from '@/components/Row';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectGroup, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { sameDrawing } from '@/lib/bitmap';
import { describe, encodedLength, MAX_COLORS, type Sprite } from '@/lib/codec';
import { type Action, gasFor } from '@/lib/gas';
import { avatarString, type Token } from '@/lib/nft';
import type { Named } from '@/lib/usePrimary';
import { type CostUnit, type Fees, formatCost, formatGas, formatGwei, knownUnit } from '@/lib/useFees';
import { cn } from '@/lib/utils';

/** a sprite before and after an update: big, and as a small round avatar */
function Side({ label, sprite }: { label: string; sprite: Sprite }) {
	return (
		<div className="grid gap-1 text-center text-xs text-muted-foreground">
			<span className="flex items-end gap-1.5">
				<span className={cn('block overflow-hidden rounded-md border', CHECKER)}>
					<SpriteImage sprite={sprite} className="size-24" alt={label} />
				</span>
				<SpriteImage sprite={sprite} className="size-10 rounded-full bg-muted" />
			</span>
			<span>
				<span className="font-medium text-foreground">{label}</span>: {describe(sprite)}
			</span>
		</div>
	);
}

/** a sprite in the menu of what to save over: how it is now */
function TokenRow({ token: { id, sprite } }: { token: Token }) {
	const length = useMemo(() => encodedLength(sprite), [sprite]);
	return (
		<span className="flex items-center gap-2.5">
			<span className={cn('block shrink-0 overflow-hidden rounded border', CHECKER)}>
				<SpriteImage sprite={sprite} className="size-10" />
			</span>
			<span className="grid text-left leading-tight">
				<span className="font-medium">#{String(id)}</span>
				<span className="text-xs text-muted-foreground">
					{describe(sprite)} • {length} bytes
				</span>
			</span>
		</span>
	);
}

/** what a name's `avatar` record says to show a sprite, and the button that puts it there */
function AvatarRecord({ chainId, contract, id, named: { primary, error }, busy, setting, onSet }: { chainId: number; contract: Address; id: bigint; named: Named; busy: boolean; setting: boolean; onSet: () => void }) {
	const avatar = avatarString(chainId, contract, id);
	const isSet = primary?.avatar.toLowerCase() === avatar.toLowerCase();
	return (
		<div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1 rounded-md border bg-background p-2 text-xs" data-testid="avatar">
			<span className="flex items-center justify-between text-muted-foreground">
				Avatar record of #{String(id)}
				<CopyButton bare value={avatar} label="avatar string" />
			</span>
			<code className="break-all">{avatar}</code>
			{primary && isSet && (
				<p className="flex items-center justify-center gap-1 pt-1 text-sm font-medium text-emerald-700 dark:text-emerald-400">
					<CheckIcon className="size-4 shrink-0" />
					<span className="min-w-0 truncate">{primary.name}'s avatar</span>
				</p>
			)}
			{primary && !isSet && (
				<>
					{/* red: it changes a real name, unlike on a testnet */}
					<Button
						variant="outline"
						className={cn('mt-1 min-w-0', chainId === mainnet.id && 'border-transparent bg-red-600 text-white hover:bg-red-600/90 hover:text-white dark:border-transparent dark:bg-red-700 dark:hover:bg-red-600')}
						disabled={busy}
						onClick={onSet}
						title={`Set ${primary.name}'s avatar to this sprite`}
					>
						{setting ? <Spinner /> : <CircleUserRoundIcon />}
						<span className="min-w-0 truncate">Set as {primary.name}'s avatar</span>
					</Button>
					{primary.avatar && (
						<p className="truncate text-center text-muted-foreground" title={primary.avatar}>
							Replaces {primary.avatar}
						</p>
					)}
				</>
			)}
			{primary === null && <p className="pt-1 text-center text-muted-foreground">With a primary name, you could set it from here.</p>}
			{error && <p className="pt-1 text-center text-red-700 dark:text-red-400">Your primary name couldn't be looked up: {error}</p>}
		</div>
	);
}

export function Mint({
	sprite,
	action,
	fees,
	unit,
	testnet,
	chainId,
	contract,
	account,
	tokens,
	target,
	named,
	busy,
	setting,
	blocked,
	onTarget,
	onWrite,
	onAvatar,
}: {
	/** undefined: too many colors */
	sprite?: Sprite;
	action: Action;
	fees?: Fees;
	/** what to show the cost in */
	unit: CostUnit;
	/** its ETH isn't worth anything */
	testnet: boolean;
	chainId: number;
	contract?: Address;
	account?: Address;
	/** the account's sprites */
	tokens: Token[];
	/** the owned sprite to redraw, or undefined to mint a new one */
	target?: bigint;
	/** the account's primary name */
	named: Named;
	busy: boolean;
	/** busy with the name's avatar */
	setting: boolean;
	/** why it can't be sent now */
	blocked?: string;
	onTarget: (id: bigint | undefined) => void;
	/** `to`: who gets a new one, if not you */
	onWrite: (to: string) => void;
	/** make the sprite the name's avatar */
	onAvatar: (id: bigint) => void;
}) {
	/** who gets it, undefined: you. Closing the field forgets it, so it's never sent to someone you don't see here */
	const [to, setTo] = useState<string>();
	const isNew = target === undefined;
	const over = tokens.find((t) => t.id === target);
	const unchanged = useMemo(() => !!over && !!sprite && sameDrawing(over.sprite, sprite), [over, sprite]);
	const hint = blocked ?? (!account && contract ? 'Connect a wallet to mint.' : isNew && to === '' ? 'Who is it for?' : unchanged ? 'Nothing has changed yet.' : undefined);
	const length = sprite && encodedLength(sprite);
	const gas = length && gasFor(action, length);
	return (
		<Panel title={target === undefined ? 'Mint' : 'Update'} icon={<SparklesIcon />} tone="norm">
			<div className="grid gap-3 px-3 pt-2 pb-3">
				{sprite && over ? (
					<div className="flex items-center justify-center gap-2" data-testid="compare">
						<Side label="Now" sprite={over.sprite} />
						<ArrowRightIcon className="size-4 shrink-0 text-muted-foreground" />
						<Side label="After" sprite={sprite} />
					</div>
				) : sprite ? (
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
						<span className="text-lg font-semibold">{formatCost(gas, unit, fees).replace(/^(?!<)/, '≈ ')}</span>
						{testnet && knownUnit(unit, fees) === 'usd' && <span className="text-xs text-muted-foreground"> if this ETH were real</span>}
						<span className="block text-xs text-muted-foreground">
							{[`${length} bytes`, knownUnit(unit, fees) !== 'gas' && `${formatGas(gas)} gas`, fees && formatGwei(fees.gasPrice)].filter(Boolean).join(' • ')}
						</span>
					</p>
				)}
				{account && contract && (
					<div className="grid gap-2 text-sm empty:hidden">
						{tokens.length > 0 && (
							<div className="flex items-center gap-2">
								<span className="w-14 text-muted-foreground">Save as</span>
								<Select value={isNew ? 'new' : String(target)} onValueChange={(v) => onTarget(v === 'new' ? undefined : BigInt(v))} disabled={busy}>
									<SelectTrigger className="min-w-0 flex-1 bg-background" aria-label="Save as">
										<SelectValue>
											{over ? (
												<>
													<span className={cn('block shrink-0 overflow-hidden rounded-sm', CHECKER)}>
														<SpriteImage sprite={over.sprite} className="size-5" />
													</span>
													#{String(over.id)}
												</>
											) : (
												<>
													<PlusIcon /> New Sprite
												</>
											)}
										</SelectValue>
									</SelectTrigger>
									<SelectContent position="popper" className="max-h-[min(24rem,var(--radix-select-content-available-height))]">
										<SelectGroup>
											<SelectItem value="new" className="py-1.5">
												<span className="flex items-center gap-2.5">
													<span className="flex size-10 shrink-0 items-center justify-center rounded border border-dashed">
														<PlusIcon />
													</span>
													<span className="font-medium">New Sprite</span>
												</span>
											</SelectItem>
										</SelectGroup>
										<SelectSeparator className="mx-0 my-0" />
										<SelectGroup>
											{tokens.map((token) => (
												<SelectItem key={String(token.id)} value={String(token.id)} textValue={`#${token.id}`} className="py-1.5">
													<TokenRow token={token} />
												</SelectItem>
											))}
										</SelectGroup>
									</SelectContent>
								</Select>
							</div>
						)}
						{isNew && to !== undefined && (
							<div className="flex items-center gap-2" title="For a name's avatar to count as verified, the address the name points to must own the sprite">
								<span className="w-14 text-muted-foreground">To</span>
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
				{account && contract && isNew && to === undefined && (
					<Button variant="outline" className="bg-background" onClick={() => setTo('')} disabled={busy}>
						<SendIcon /> Mint to someone else
					</Button>
				)}
				<Button className="bg-ens-blue text-white hover:bg-ens-blue/85" size="lg" disabled={!sprite || !account || !contract || busy || !!hint} onClick={() => onWrite(to ?? '')} data-testid="write">
					{busy && !setting ? <Spinner /> : target === undefined ? <SparklesIcon /> : <SaveIcon />}
					{target === undefined ? 'Mint' : `Update #${target}`}
				</Button>
				{hint && <p className="text-center text-xs text-muted-foreground">{hint}</p>}
				{target !== undefined && contract && (
					<AvatarRecord chainId={chainId} contract={contract} id={target} named={named} busy={busy} setting={setting} onSet={() => onAvatar(target)} />
				)}
			</div>
		</Panel>
	);
}
